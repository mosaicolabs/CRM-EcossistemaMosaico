import type { Id } from "@mosaico-crm/kernel";

/**
 * Situação da avaliação de um lead AFILIADO, como o `atendimento` a enxerga (plano 005, Tarefa F).
 * `SEM_AVALIACAO` é a situação do lead que ainda não tem avaliação; os demais são os estados do
 * módulo `afiliados`, com os mesmos nomes.
 */
export type SituacaoDeAvaliacao =
  | "SEM_AVALIACAO"
  | "EM_AVALIACAO"
  | "COMPLEMENTO_PEDIDO"
  | "APROVADO_AGUARDANDO_LIBERACAO"
  | "LIBERADO"
  | "RECUSADO";

/** Filtro da porta. Sem `situacao` nem `contaDirecionadaId`, a porta devolve todo lead com avaliação. */
export interface FiltroSituacoes {
  situacao?: Exclude<SituacaoDeAvaliacao, "SEM_AVALIACAO">;
  /**
   * Aprovados com direcionamento vigente para esta conta: o lead está aguardando liberação ou
   * liberado, e a última decisão de aprovação o direcionou para a conta.
   */
  contaDirecionadaId?: Id;
}

/**
 * Porta do `atendimento` para a situação da avaliação. Quem implementa é o módulo `afiliados`
 * (ligado na composição); o `atendimento` nunca lê o schema `afiliados`.
 */
export interface SituacoesDeAvaliacao {
  /** Situação de cada lead pedido. Lead sem avaliação vem como `SEM_AVALIACAO`. */
  situacoesPorLeads(leadIds: readonly Id[]): Promise<Map<Id, SituacaoDeAvaliacao>>;
  /** Ids dos leads com avaliação que casam com o filtro. */
  leadsPorFiltro(filtro: FiltroSituacoes): Promise<Id[]>;
}
