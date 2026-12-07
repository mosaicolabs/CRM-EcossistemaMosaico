import { conflito, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import {
  alterarFila,
  ativarFila,
  conferirChavesAtivas,
  criarFila,
  definirHorarioFila,
  definirAutoRedistribuicao,
  definirPrazoFila,
  desativarFila,
  type Fila,
} from "../dominio/fila.js";
import type { IntervaloSemanal } from "../dominio/horario.js";
import type { Jornada } from "../dominio/tipos.js";
import { auditar, filaNaoEncontrada, salvarTratando } from "./comum.js";
import type {
  AtorAtendimento,
  DependenciasAtendimento,
  MembroDaCarteira,
  Pagina,
  Paginacao,
} from "./portas.js";

export interface EntradaCriarFila {
  nome: string;
  jornada: Jornada;
  contas: Id[];
  requestId: string;
}
export interface EntradaAlterarFila {
  filaId: Id;
  nome?: string;
  contas?: Id[];
  requestId: string;
}
export interface EntradaDefinirHorarioFila {
  filaId: Id;
  intervalos: IntervaloSemanal[];
  requestId: string;
}
export interface EntradaDefinirPrazoFila {
  filaId: Id;
  minutos: number;
  requestId: string;
}
export interface EntradaAutoRedistribuicao {
  filaId: Id;
  ligada: boolean;
  requestId: string;
}
export interface EntradaFila {
  filaId: Id;
  requestId: string;
}
export interface EntradaMembro {
  filaId: Id;
  usuarioId: Id;
  requestId: string;
}

const NOME_REPETIDO = "Já existe uma fila com este nome.";

/**
 * Filas e carteiras: criar, alterar, horário, prazo, ativar/desativar e membros. Só quem tem
 * `filas.configurar` (o CEO). Toda escrita audita na mesma transação.
 */
export class GerenciarFilas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async listar(ator: AtorAtendimento, opcoes: Paginacao): Promise<Resultado<Pagina<Fila>>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.repo.listarFilas(opcoes));
  }

  async criar(ator: AtorAtendimento, entrada: EntradaCriarFila): Promise<Resultado<Fila>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const fila = criarFila(entrada, deps.relogio);
      if (!fila.ok) return fila;
      const contas = await this.conferirContas(fila.valor.contas, tx);
      if (!contas.ok) return contas;
      const salvo = await salvarTratando(() => deps.repo.salvarFila(tx, fila.valor), "FILA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps.auditoria, tx, ator, ACOES.filaCriada, { tipo: "fila", id: fila.valor.id }, entrada.requestId, {
        jornada: fila.valor.jornada ?? "nenhuma",
        contas: fila.valor.contas.join(","),
      });
      return ok(fila.valor);
    });
  }

  async alterar(ator: AtorAtendimento, entrada: EntradaAlterarFila): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.filaAlterada, async (fila, tx) => {
      const nova = alterarFila(fila, entrada, this.deps.relogio);
      if (!nova.ok) return nova;
      if (entrada.contas !== undefined) {
        const contas = await this.conferirContas(nova.valor.contas, tx);
        if (!contas.ok) return contas;
        // A fila está travada (alterarCom): a ativação de chave também trava a fila ao conferir,
        // então nenhuma chave ativa nova escapa desta leitura.
        const chaves = conferirChavesAtivas(nova.valor, await this.deps.chaves.ativasDaFila(fila.id, tx));
        if (!chaves.ok) return chaves;
      }
      return ok({ fila: nova.valor, metadados: { contas: nova.valor.contas.join(",") } });
    });
  }

  async definirHorario(ator: AtorAtendimento, entrada: EntradaDefinirHorarioFila): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.horarioFilaDefinido, async (fila) => {
      const nova = definirHorarioFila(fila, entrada.intervalos, this.deps.relogio);
      if (!nova.ok) return nova;
      return ok({ fila: nova.valor, metadados: { intervalos: String(nova.valor.horario?.length ?? 0) } });
    });
  }

  async definirPrazo(ator: AtorAtendimento, entrada: EntradaDefinirPrazoFila): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.prazoFilaDefinido, async (fila) => {
      const nova = definirPrazoFila(fila, entrada.minutos, this.deps.relogio);
      if (!nova.ok) return nova;
      return ok({ fila: nova.valor, metadados: { minutos: String(entrada.minutos) } });
    });
  }

  /** Liga/desliga a redistribuição automática por prazo estourado (desligada por padrão). */
  async definirAutoRedistribuicao(ator: AtorAtendimento, entrada: EntradaAutoRedistribuicao): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.filaAutoRedistribuicaoDefinida, async (fila) => {
      const nova = definirAutoRedistribuicao(fila, entrada.ligada, this.deps.relogio);
      if (!nova.ok) return nova;
      return ok({ fila: nova.valor, metadados: { ligada: String(entrada.ligada) } });
    });
  }

  async ativar(ator: AtorAtendimento, entrada: EntradaFila): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.filaAtivada, async (fila) => {
      const nova = ativarFila(fila, this.deps.relogio);
      return nova.ok ? ok({ fila: nova.valor }) : nova;
    });
  }

  async desativar(ator: AtorAtendimento, entrada: EntradaFila): Promise<Resultado<Fila>> {
    return this.alterarCom(ator, entrada.filaId, entrada.requestId, ACOES.filaDesativada, async (fila) => {
      const nova = desativarFila(fila, this.deps.relogio);
      return nova.ok ? ok({ fila: nova.valor }) : nova;
    });
  }

  async listarMembros(ator: AtorAtendimento, entrada: { filaId: Id }): Promise<Resultado<MembroDaCarteira[]>> {
    const permitido = this.deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    if (!(await this.deps.repo.buscarFila(entrada.filaId))) return filaNaoEncontrada();
    return ok(await this.deps.repo.listarMembros(entrada.filaId));
  }

  /**
   * Põe o usuário na carteira. Na reserva, só um CEO ativo. Nas demais, só quem pode atender as
   * contas da fila (o gestor de parceiro precisa de todas na carteira dele).
   */
  async adicionarMembro(ator: AtorAtendimento, entrada: EntradaMembro): Promise<Resultado<MembroDaCarteira>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      await deps.repo.travarFila(tx, entrada.filaId);
      const fila = await deps.repo.buscarFila(entrada.filaId, tx);
      if (!fila) return filaNaoEncontrada();
      const usuario = await deps.usuarios.buscar(entrada.usuarioId, tx);
      if (!usuario) return falha("NAO_ENCONTRADO", "Usuário não encontrado.");
      const pode = fila.reserva ? deps.usuarios.ehCeoAtivo(usuario) : deps.usuarios.podeAtender(usuario, fila.contas);
      if (!pode) {
        return conflito(
          fila.reserva ? "FILA_RESERVA_SO_CEO" : "FILA_USUARIO_NAO_ATENDE",
          fila.reserva
            ? "A fila reserva só recebe um CEO ativo."
            : "Este usuário não pode atender as contas desta fila (inativo, perfil ou carteira de contas).",
        );
      }
      const desde = deps.relogio.agora();
      const salvo = await salvarTratando(
        () => deps.repo.adicionarMembro(tx, fila.id, usuario.id, desde),
        "MEMBRO_JA_NA_FILA",
        "O usuário já está na carteira desta fila.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps.auditoria, tx, ator, ACOES.membroAdicionado, { tipo: "fila", id: fila.id }, entrada.requestId, {
        usuarioId: usuario.id,
      });
      return ok({ usuarioId: usuario.id, desde });
    });
  }

  async removerMembro(ator: AtorAtendimento, entrada: EntradaMembro): Promise<Resultado<void>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      await deps.repo.travarFila(tx, entrada.filaId);
      const fila = await deps.repo.buscarFila(entrada.filaId, tx);
      if (!fila) return filaNaoEncontrada();
      const membros = await deps.repo.listarMembros(fila.id, tx);
      if (!membros.some((m) => m.usuarioId === entrada.usuarioId)) {
        return falha("NAO_ENCONTRADO", "O usuário não está na carteira desta fila.");
      }
      if (fila.reserva && membros.length <= 1) {
        return conflito("FILA_RESERVA_ULTIMO_CEO", "A fila reserva precisa de ao menos um CEO na carteira.");
      }
      await deps.repo.removerMembro(tx, fila.id, entrada.usuarioId);
      await auditar(deps.auditoria, tx, ator, ACOES.membroRemovido, { tipo: "fila", id: fila.id }, entrada.requestId, {
        usuarioId: entrada.usuarioId,
      });
      return ok(undefined);
    });
  }

  /** Lê a fila travada, aplica a mudança, grava e audita. */
  private async alterarCom(
    ator: AtorAtendimento,
    filaId: Id,
    requestId: string,
    acao: string,
    mudar: (fila: Fila, tx: Transacao) => Promise<Resultado<{ fila: Fila; metadados?: Record<string, string> }>>,
  ): Promise<Resultado<Fila>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurar(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      await deps.repo.travarFila(tx, filaId);
      const atual = await deps.repo.buscarFila(filaId, tx);
      if (!atual) return filaNaoEncontrada();
      const mudanca = await mudar(atual, tx);
      if (!mudanca.ok) return mudanca;
      const salvo = await salvarTratando(() => deps.repo.salvarFila(tx, mudanca.valor.fila), "FILA_NOME_REPETIDO", NOME_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(deps.auditoria, tx, ator, acao, { tipo: "fila", id: filaId }, requestId, mudanca.valor.metadados);
      return ok(mudanca.valor.fila);
    });
  }

  /** Toda conta da fila precisa existir no catálogo. */
  private async conferirContas(contas: readonly Id[], tx: Transacao): Promise<Resultado<void>> {
    for (const contaId of contas) {
      if (!(await this.deps.contas.existe(contaId, tx))) {
        return falha("NAO_ENCONTRADO", "Conta não encontrada.", { campo: "contas" });
      }
    }
    return ok(undefined);
  }
}
