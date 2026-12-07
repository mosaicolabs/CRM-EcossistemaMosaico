import type { Id } from "@mosaico-crm/kernel";

/**
 * Estados da avaliação do lead AFILIADO (plano 005, D2 e D15). A decisão (aprovar, recusar,
 * liberar) é das tarefas seguintes; aqui ficam os estados, as transições e a regra de marcação.
 */
export const ESTADOS_AVALIACAO = [
  "EM_AVALIACAO",
  "COMPLEMENTO_PEDIDO",
  "APROVADO_AGUARDANDO_LIBERACAO",
  "LIBERADO",
  "RECUSADO",
] as const;

export type EstadoAvaliacao = (typeof ESTADOS_AVALIACAO)[number];

export const VALORES_MARCACAO = ["ATENDE", "NAO_ATENDE", "NAO_SE_APLICA"] as const;
export type ValorMarcacao = (typeof VALORES_MARCACAO)[number];

/** Limite da observação livre de uma marcação (texto livre: dado pessoal, nunca em log). */
export const LIMITE_OBSERVACAO = 500;

/**
 * Transições permitidas. `EM_AVALIACAO` decide ou pede complemento; `COMPLEMENTO_PEDIDO` volta
 * para `EM_AVALIACAO`; `APROVADO_AGUARDANDO_LIBERACAO` libera ou é reaberto; `RECUSADO` só é
 * reaberto. `LIBERADO` é final. A criação (de nada para `EM_AVALIACAO`) não está aqui: é `null`.
 */
const TRANSICOES: Readonly<Record<EstadoAvaliacao, readonly EstadoAvaliacao[]>> = {
  EM_AVALIACAO: ["COMPLEMENTO_PEDIDO", "APROVADO_AGUARDANDO_LIBERACAO", "RECUSADO"],
  COMPLEMENTO_PEDIDO: ["EM_AVALIACAO"],
  APROVADO_AGUARDANDO_LIBERACAO: ["LIBERADO", "EM_AVALIACAO"],
  LIBERADO: [],
  RECUSADO: ["EM_AVALIACAO"],
};

/** `de` nulo é a criação: só admite abrir em `EM_AVALIACAO`. */
export function transicaoPermitida(de: EstadoAvaliacao | null, para: EstadoAvaliacao): boolean {
  if (de === null) return para === "EM_AVALIACAO";
  return TRANSICOES[de].includes(para);
}

/** Só se marca critério enquanto a avaliação está aberta para análise. */
export function estadoMarcavel(estado: EstadoAvaliacao): boolean {
  return estado === "EM_AVALIACAO" || estado === "COMPLEMENTO_PEDIDO";
}

/** Jornada do lead, como o módulo a enxerga (a do `atendimento`, sem importar o módulo). */
export type JornadaDoLead = "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO";

/** Uma avaliação por lead AFILIADO. */
export interface AvaliacaoDoLead {
  id: Id;
  leadId: Id;
  estado: EstadoAvaliacao;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Histórico de uma mudança de estado: quem, quando, de onde e para onde. Nunca apagado. */
export interface TransicaoDaAvaliacao {
  id: Id;
  avaliacaoId: Id;
  de: EstadoAvaliacao | null;
  para: EstadoAvaliacao;
  atorId: Id;
  ocorridoEm: Date;
}

/** Marcação atual de um critério numa avaliação. Continua legível mesmo se o critério for desativado. */
export interface MarcacaoDoCriterio {
  id: Id;
  avaliacaoId: Id;
  criterioId: Id;
  valor: ValorMarcacao;
  observacao: string | null;
  atorId: Id;
  atualizadoEm: Date;
}
