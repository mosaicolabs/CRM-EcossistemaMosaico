import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { Tarefa } from "../dominio/tarefa.js";

/**
 * Rodízio e tarefas do atendimento (T1.5). Leituras aceitam `tx` opcional.
 *
 * Travas (evitam deadlock): a distribuição inicial trava o ponteiro do rodízio e só cria linhas
 * novas (lead e tarefa); o verificador de prazos trava lead → tarefa → ponteiro; a redistribuição
 * manual trava só o lead. Nenhum caminho trava um lead já existente depois do ponteiro.
 */
export interface RepositorioDistribuicao {
  /**
   * Trava o ponteiro do rodízio da fila (`SELECT … FOR UPDATE`, criando a linha se ainda não
   * existe) e devolve o último atribuído. Duas atribuições simultâneas na mesma fila se
   * serializam aqui: a segunda lê o ponteiro já gravado pela primeira.
   */
  travarRodizio(tx: Transacao, filaId: Id): Promise<Id | null>;
  /** Grava o último atribuído (o ponteiro precisa estar travado nesta transação). */
  gravarRodizio(tx: Transacao, filaId: Id, usuarioId: Id, em: Date): Promise<void>;

  /** Cria ou atualiza a tarefa. Lança `ConflitoDeUnicidade` se o lead já tem outra ABERTA. */
  salvarTarefa(tx: Transacao, tarefa: Tarefa): Promise<void>;
  buscarTarefa(id: Id, tx?: Transacao): Promise<Tarefa | null>;
  /** Trava a linha da tarefa até o fim da transação. */
  travarTarefa(tx: Transacao, id: Id): Promise<void>;
  /** A tarefa ABERTA do lead, se houver. */
  tarefaAbertaDoLead(leadId: Id, tx?: Transacao): Promise<Tarefa | null>;
  /**
   * Tarefas ABERTAS vencidas até `instante` e ainda sem alerta, mais antigas primeiro (desempate
   * por id). Com `depois`, só as que vêm depois dessa posição `(vencimento, id)` nessa ordem (o
   * cursor do verificador). Sem trava: o verificador trava lead e tarefa, um por vez, e confere
   * de novo.
   */
  vencidasSemAlerta(
    instante: Date,
    limite: number,
    depois?: PosicaoDeTarefa,
  ): Promise<Array<{ tarefaId: Id; leadId: Id; vencimento: Date }>>;
}

/** Posição de uma tarefa na ordem do verificador de prazos: `(vencimento, id)`. */
export interface PosicaoDeTarefa {
  vencimento: Date;
  id: Id;
}
