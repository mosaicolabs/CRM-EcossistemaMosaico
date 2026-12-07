import { z } from "zod";
import { ORIGENS_AFILIADO, PAGAMENTOS_AFILIADO, SEGMENTOS_AFILIADO, VENDAS_AFILIADO } from "./captacao.js";

/**
 * Contratos da avaliação de afiliados (`/api/crm/v1/afiliados/*`, Fase 2, Tarefa A). Corpos
 * estritos: campo extra é recusado. Nenhum campo de CPF existe nesta fase (plano 005, D9).
 */

export const ESTADOS_AVALIACAO_API = [
  "EM_AVALIACAO",
  "COMPLEMENTO_PEDIDO",
  "APROVADO_AGUARDANDO_LIBERACAO",
  "LIBERADO",
  "RECUSADO",
] as const;
export const VALORES_MARCACAO_API = ["ATENDE", "NAO_ATENDE", "NAO_SE_APLICA"] as const;

export type EstadoAvaliacaoApi = (typeof ESTADOS_AVALIACAO_API)[number];
export type ValorMarcacaoApi = (typeof VALORES_MARCACAO_API)[number];

const id = z.uuid();
const nomeCriterio = z.string().trim().min(1).max(120);
const descricaoCriterio = z.string().max(500);
const observacao = z.string().max(500);
const ordem = z.number().int().min(0).max(10_000);
const valorMarcacao = z.enum(VALORES_MARCACAO_API);

/** Ao menos um campo num PATCH. */
const naoVazio = <T extends z.ZodRawShape>(forma: T) =>
  z.strictObject(forma).refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });

export const paramsCriterioAfiliado = z.strictObject({ id });
export const paramsAvaliacaoLead = z.strictObject({ leadId: id });
export const paramsAvaliacaoLeadCriterio = z.strictObject({ leadId: id, criterioId: id });

export const consultaCriterios = z.strictObject({
  incluirInativos: z.stringbool().default(false),
});

export const corpoCriarCriterio = z.strictObject({
  nome: nomeCriterio,
  descricao: descricaoCriterio.nullable().optional(),
  ordem: ordem.optional(),
  ativo: z.boolean().optional(),
});

export const corpoAlterarCriterio = naoVazio({
  nome: nomeCriterio.optional(),
  descricao: descricaoCriterio.nullable().optional(),
  ordem: ordem.optional(),
  ativo: z.boolean().optional(),
});

export const corpoAbrirAvaliacao = z.strictObject({ leadId: id });

// Nota automática (Fase 2, Tarefa B, D7): pesos por valor dos campos fechados do formulário. Os
// valores aceitos são os do contrato do formulário de afiliado (captacao.ts), nenhum outro.
const pontosNota = z.number().int().min(0).max(100);
export const pesosRegraNota = z.strictObject({
  vendas: z.partialRecord(z.enum(VENDAS_AFILIADO), pontosNota),
  segmentos: z.partialRecord(z.enum(SEGMENTOS_AFILIADO), pontosNota),
  pagamento: z.partialRecord(z.enum(PAGAMENTOS_AFILIADO), pontosNota),
  comoConheceu: z.partialRecord(z.enum(ORIGENS_AFILIADO), pontosNota),
});
export const corpoPublicarRegraNota = z.strictObject({
  pesos: pesosRegraNota,
  bonusMorno: pontosNota,
});

export const corpoMarcarCriterio = z.strictObject({
  valor: valorMarcacao,
  observacao: observacao.nullable().optional(),
});

export interface RespostaCriterio {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  ordem: number;
}

export interface RespostaMarcacao {
  criterioId: string;
  criterioNome: string;
  criterioAtivo: boolean;
  valor: ValorMarcacaoApi;
  observacao: string | null;
  atualizadoEm: string;
}

export interface RespostaTransicaoAvaliacao {
  de: EstadoAvaliacaoApi | null;
  para: EstadoAvaliacaoApi;
  atorId: string;
  ocorridoEm: string;
}

export interface RespostaAvaliacao {
  id: string;
  leadId: string;
  estado: EstadoAvaliacaoApi;
  criadoEm: string;
  atualizadoEm: string;
  marcacoes: RespostaMarcacao[];
  historico: RespostaTransicaoAvaliacao[];
  /** Notas calculadas, em ordem cronológica. A última é a vigente; vazio = nota pendente. */
  notas: RespostaNotaAvaliacao[];
}

export interface RespostaRegraNota {
  id: string;
  versao: number;
  ativa: boolean;
  pesos: z.infer<typeof pesosRegraNota>;
  bonusMorno: number;
  criadaEm: string;
  criadaPor: string;
}

export interface RespostaParcelaNota {
  campo: string;
  valor: string;
  pontos: number;
}

export interface RespostaNotaAvaliacao {
  id: string;
  regraVersao: number;
  total: number;
  parcelas: RespostaParcelaNota[];
  calculadaEm: string;
  atorId: string;
}
