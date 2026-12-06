import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import {
  ConflitoDeUnicidade,
  type MembroDaCarteira,
  type Pagina,
  type Paginacao,
  type RepositorioAtendimento,
} from "../casos-de-uso/portas.js";
import type { Atendente } from "../dominio/atendente.js";
import type { Fila } from "../dominio/fila.js";

const copiarFila = (f: Fila): Fila => ({
  ...f,
  contas: [...f.contas].sort(),
  horario: f.horario ? f.horario.map((i) => ({ ...i })) : null,
});
const copiarAtendente = (a: Atendente): Atendente => ({
  ...a,
  horarioTrabalho: a.horarioTrabalho ? a.horarioTrabalho.map((i) => ({ ...i })) : null,
});

/** Repositório do atendimento em memória, com as mesmas regras de unicidade e o desfazer na transação. */
export class RepositorioAtendimentoEmMemoria implements RepositorioAtendimento {
  private readonly filas = new Map<Id, Fila>();
  private readonly membros: Array<{ filaId: Id; usuarioId: Id; desde: Date }> = [];
  private readonly atendentes = new Map<Id, Atendente>();
  private readonly seeds = new Set<number>();

  async buscarFila(id: Id): Promise<Fila | null> {
    const f = this.filas.get(id);
    return f ? copiarFila(f) : null;
  }

  async buscarFilaReserva(): Promise<Fila | null> {
    for (const f of this.filas.values()) if (f.reserva) return copiarFila(f);
    return null;
  }

  async listarFilas(o: Paginacao): Promise<Pagina<Fila>> {
    const todas = [...this.filas.values()].sort(
      (a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || a.id.localeCompare(b.id),
    );
    return { itens: todas.slice(o.deslocamento, o.deslocamento + o.limite).map(copiarFila), total: todas.length };
  }

  async salvarFila(tx: Transacao, fila: Fila): Promise<void> {
    for (const outra of this.filas.values()) {
      if (outra.id === fila.id) continue;
      if (outra.nome === fila.nome || (outra.reserva && fila.reserva)) throw new ConflitoDeUnicidade();
    }
    const anterior = this.filas.get(fila.id);
    // Reserva e jornada só entram na criação.
    const gravada = anterior ? { ...copiarFila(fila), reserva: anterior.reserva, jornada: anterior.jornada, criadoEm: anterior.criadoEm } : copiarFila(fila);
    this.filas.set(fila.id, gravada);
    aoDesfazer(tx, () => {
      if (anterior) this.filas.set(fila.id, anterior);
      else this.filas.delete(fila.id);
    });
  }

  async travarFila(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async listarMembros(filaId: Id): Promise<MembroDaCarteira[]> {
    return this.membros
      .filter((m) => m.filaId === filaId)
      .sort((a, b) => a.desde.getTime() - b.desde.getTime() || a.usuarioId.localeCompare(b.usuarioId))
      .map((m) => ({ usuarioId: m.usuarioId, desde: m.desde }));
  }

  async adicionarMembro(tx: Transacao, filaId: Id, usuarioId: Id, desde: Date): Promise<void> {
    if (!this.filas.has(filaId)) throw new Error("fila inexistente (chave estrangeira)");
    if (this.membros.some((m) => m.filaId === filaId && m.usuarioId === usuarioId)) throw new ConflitoDeUnicidade();
    const linha = { filaId, usuarioId, desde };
    this.membros.push(linha);
    aoDesfazer(tx, () => {
      const i = this.membros.indexOf(linha);
      if (i >= 0) this.membros.splice(i, 1);
    });
  }

  async removerMembro(tx: Transacao, filaId: Id, usuarioId: Id): Promise<boolean> {
    const i = this.membros.findIndex((m) => m.filaId === filaId && m.usuarioId === usuarioId);
    if (i < 0) return false;
    const [linha] = this.membros.splice(i, 1);
    aoDesfazer(tx, () => {
      if (linha) this.membros.push(linha);
    });
    return true;
  }

  async filasDoMembro(usuarioId: Id): Promise<Id[]> {
    return this.membros.filter((m) => m.usuarioId === usuarioId).map((m) => m.filaId);
  }

  async buscarAtendente(usuarioId: Id): Promise<Atendente | null> {
    const a = this.atendentes.get(usuarioId);
    return a ? copiarAtendente(a) : null;
  }

  async salvarAtendente(tx: Transacao, a: Atendente): Promise<void> {
    const anterior = this.atendentes.get(a.usuarioId);
    this.atendentes.set(a.usuarioId, copiarAtendente(a));
    aoDesfazer(tx, () => {
      if (anterior) this.atendentes.set(a.usuarioId, anterior);
      else this.atendentes.delete(a.usuarioId);
    });
  }

  async travarSeed(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async seedAplicado(versao: number): Promise<boolean> {
    return this.seeds.has(versao);
  }

  async registrarSeed(tx: Transacao, versao: number): Promise<void> {
    if (this.seeds.has(versao)) throw new ConflitoDeUnicidade();
    this.seeds.add(versao);
    aoDesfazer(tx, () => {
      this.seeds.delete(versao);
    });
  }
}
