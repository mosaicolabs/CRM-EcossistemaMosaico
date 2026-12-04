import type { Id } from "@mosaico-crm/kernel";
import type { PaginaDeAvisos, RepositorioAvisos } from "../casos-de-uso/portas.js";
import type { Aviso } from "../dominio/aviso.js";

/** Avisos em memória, com a mesma unicidade (evento, usuário) do banco. */
export class RepositorioAvisosEmMemoria implements RepositorioAvisos {
  readonly avisos: Aviso[] = [];
  /** Liga uma falha em `gravar` (para provar que a falha de aviso não afeta o lead). */
  falharAoGravar: Error | null = null;

  async gravar(avisos: readonly Aviso[]): Promise<void> {
    if (this.falharAoGravar) throw this.falharAoGravar;
    for (const a of avisos) {
      if (!this.avisos.some((x) => x.eventoId === a.eventoId && x.usuarioId === a.usuarioId)) this.avisos.push({ ...a });
    }
  }

  async doEvento(eventoId: Id, usuarioIds: readonly Id[]): Promise<Aviso[]> {
    return this.avisos.filter((a) => a.eventoId === eventoId && usuarioIds.includes(a.usuarioId)).map((a) => ({ ...a }));
  }

  async listar(usuarioId: Id, o: { limite: number; deslocamento: number; soNaoLidos: boolean }): Promise<PaginaDeAvisos> {
    const meus = this.avisos.filter((a) => a.usuarioId === usuarioId);
    const filtrados = meus
      .filter((a) => !o.soNaoLidos || a.lidoEm === null)
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime() || (a.id < b.id ? 1 : -1));
    return {
      itens: filtrados.slice(o.deslocamento, o.deslocamento + o.limite).map((a) => ({ ...a })),
      total: filtrados.length,
      naoLidos: meus.filter((a) => a.lidoEm === null).length,
    };
  }

  async marcarLido(usuarioId: Id, avisoId: Id, instante: Date): Promise<Aviso | null> {
    const a = this.avisos.find((x) => x.id === avisoId && x.usuarioId === usuarioId);
    if (!a) return null;
    if (a.lidoEm === null) a.lidoEm = instante;
    return { ...a };
  }
}
