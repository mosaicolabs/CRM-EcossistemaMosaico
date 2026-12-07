import { conflito, falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import type { EstadoAvaliacao } from "./avaliacao.js";

/**
 * Entrevista, decisão e direcionamento (plano 005, Tarefa C; D10, D11 e D15). Anotações e motivos
 * são texto livre (dado pessoal): ficam só nas tabelas do módulo e nunca vão para log, evento,
 * auditoria técnica nem envelope de erro.
 */

/** Decisões que o avaliador toma numa avaliação `EM_AVALIACAO`. */
export const DECISOES = ["APROVAR", "RECUSAR", "PEDIR_COMPLEMENTO"] as const;
export type Decisao = (typeof DECISOES)[number];

/** O que fica gravado no histórico de decisões: as decisões e a reabertura (D15, com motivo). */
export const TIPOS_DECISAO = [...DECISOES, "REABRIR"] as const;
export type TipoDecisao = (typeof TIPOS_DECISAO)[number];

/** Limite das anotações da entrevista (D10). */
export const LIMITE_ANOTACOES = 4000;
/** Limite do motivo (recusa, complemento, aprovação ou reabertura). */
export const LIMITE_MOTIVO = 1000;
/** Limite de contas de parceiro num direcionamento. */
export const LIMITE_FRENTES = 20;

/** Estado de destino de cada decisão. */
export function destinoDaDecisao(decisao: Decisao): EstadoAvaliacao {
  switch (decisao) {
    case "APROVAR":
      return "APROVADO_AGUARDANDO_LIBERACAO";
    case "RECUSAR":
      return "RECUSADO";
    case "PEDIR_COMPLEMENTO":
      return "COMPLEMENTO_PEDIDO";
  }
}

/** Só se reabre o que foi aprovado (antes da liberação) ou recusado (D15). */
export function estadoReabre(estado: EstadoAvaliacao): boolean {
  return estado === "APROVADO_AGUARDANDO_LIBERACAO" || estado === "RECUSADO";
}

const textoOuNulo = (t: string | null | undefined): string | null => (t && t.trim() ? t.trim() : null);

/**
 * Confere a decisão antes de gravar: aprovar exige ao menos uma frente; recusar exige motivo; frentes
 * só na aprovação. Devolve as frentes sem repetição e o motivo aparado (ou `null`). As mensagens
 * nunca repetem o texto recebido.
 */
export function validarDecisao(
  decisao: Decisao,
  frentes: readonly Id[],
  motivo: string | null | undefined,
): Resultado<{ frentes: Id[]; motivo: string | null }> {
  const unicas = [...new Set(frentes)];
  const limpo = textoOuNulo(motivo);
  if (limpo !== null && limpo.length > LIMITE_MOTIVO) {
    return falha("VALIDACAO", `O motivo passa de ${LIMITE_MOTIVO} caracteres.`, { campo: "motivo" });
  }
  if (unicas.length > LIMITE_FRENTES) {
    return falha("VALIDACAO", `Escolha até ${LIMITE_FRENTES} contas.`, { campo: "frentes" });
  }
  if (decisao === "APROVAR") {
    if (unicas.length === 0) return conflito("APROVAR_SEM_FRENTE", "Escolha ao menos uma conta de parceiro para aprovar.");
  } else if (unicas.length > 0) {
    return falha("VALIDACAO", "Contas de parceiro só na aprovação.", { campo: "frentes" });
  }
  if (decisao === "RECUSAR" && limpo === null) return conflito("RECUSAR_SEM_MOTIVO", "Informe o motivo da recusa.");
  return ok({ frentes: unicas, motivo: limpo });
}

/** Motivo obrigatório da reabertura (D15). */
export function validarMotivoReabertura(motivo: string | null | undefined): Resultado<string> {
  const limpo = textoOuNulo(motivo);
  if (limpo === null) return falha("VALIDACAO", "Informe o motivo da reabertura.", { campo: "motivo" });
  if (limpo.length > LIMITE_MOTIVO) {
    return falha("VALIDACAO", `O motivo passa de ${LIMITE_MOTIVO} caracteres.`, { campo: "motivo" });
  }
  return ok(limpo);
}

/** Anotações (1 a 4.000 caracteres) e data não futura da entrevista. */
export function validarEntrevista(
  dados: { realizadaEm: Date; anotacoes: string },
  agora: Date,
): Resultado<{ realizadaEm: Date; anotacoes: string }> {
  const anotacoes = dados.anotacoes.trim();
  if (anotacoes.length === 0) return falha("VALIDACAO", "Escreva as anotações da entrevista.", { campo: "anotacoes" });
  if (anotacoes.length > LIMITE_ANOTACOES) {
    return falha("VALIDACAO", `As anotações passam de ${LIMITE_ANOTACOES} caracteres.`, { campo: "anotacoes" });
  }
  if (Number.isNaN(dados.realizadaEm.getTime()) || dados.realizadaEm.getTime() > agora.getTime()) {
    return falha("VALIDACAO", "A data da entrevista não pode estar no futuro.", { campo: "realizadaEm" });
  }
  return ok({ realizadaEm: dados.realizadaEm, anotacoes });
}

/** Entrevista registrada (D10): data, quem entrevistou e anotações. Sem agenda nem convite. */
export interface EntrevistaDaAvaliacao {
  id: Id;
  avaliacaoId: Id;
  realizadaEm: Date;
  entrevistadorId: Id;
  anotacoes: string;
  registradaEm: Date;
}

/**
 * Decisão gravada (ou reabertura). `contaIds` é o direcionamento (D11): só na aprovação. Nunca
 * apagada: a decisão atual é a última; as anteriores ficam no histórico.
 */
export interface DecisaoDaAvaliacao {
  id: Id;
  avaliacaoId: Id;
  tipo: TipoDecisao;
  motivo: string | null;
  contaIds: Id[];
  atorId: Id;
  decididaEm: Date;
}
