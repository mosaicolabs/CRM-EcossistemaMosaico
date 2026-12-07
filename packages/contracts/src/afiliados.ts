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

// Tarefa C: entrevista, decisão e reabertura. Anotações e motivos são texto livre (dado pessoal):
// nunca em URL; as regras de negócio (aprovar com frente, recusar com motivo) ficam no domínio, que
// responde CONFLITO com motivo estável.
export const DECISOES_API = ["APROVAR", "RECUSAR", "PEDIR_COMPLEMENTO"] as const;
export const TIPOS_DECISAO_API = [...DECISOES_API, "REABRIR"] as const;
export type DecisaoApi = (typeof DECISOES_API)[number];
export type TipoDecisaoApi = (typeof TIPOS_DECISAO_API)[number];

const motivo = z.string().max(1000);

export const corpoRegistrarEntrevista = z.strictObject({
  realizadaEm: z.iso.datetime({ offset: true }),
  anotacoes: z.string().trim().min(1).max(4000),
});

export const corpoDecidirAvaliacao = z.strictObject({
  decisao: z.enum(DECISOES_API),
  frentes: z.array(id).max(20).default([]),
  motivo: motivo.nullable().optional(),
});

export const corpoReabrirAvaliacao = z.strictObject({
  motivo: motivo.trim().min(1),
});

export const corpoRetomarAvaliacao = z.strictObject({});

// Tarefa D: liberação manual no Sistema Comercial (só `afiliados.liberar`). A observação é texto
// livre (dado pessoal): fica no corpo, nunca na URL, em log, evento ou auditoria.
export const corpoConfirmarLiberacao = z.strictObject({
  observacao: motivo.nullable().optional(),
});

export interface RespostaEntrevista {
  id: string;
  realizadaEm: string;
  entrevistadorId: string;
  anotacoes: string;
  registradaEm: string;
}

export interface RespostaDecisao {
  id: string;
  tipo: TipoDecisaoApi;
  motivo: string | null;
  /** Direcionamento: contas de parceiro escolhidas (só na aprovação). */
  contaIds: string[];
  atorId: string;
  decididaEm: string;
}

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
  /** Entrevistas na ordem de registro. */
  entrevistas: RespostaEntrevista[];
  /** Decisões e reaberturas em ordem cronológica; a última é a atual. */
  decisoes: RespostaDecisao[];
  /** Liberação confirmada (Tarefa D). Nula antes de liberar. A observação não volta pela API (texto livre). */
  liberacao: RespostaLiberacao | null;
}

export interface RespostaLiberacao {
  confirmadaPor: string;
  confirmadaEm: string;
}

/** Conta de parceiro para o direcionamento (Tarefa E): id, nome e frente. */
export interface RespostaContaParceiro {
  id: string;
  nome: string;
  codigoFrente: string | null;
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

// --- Esquemas de resposta (a CRM valida o que recebe; o tipo sai daqui). ---

const respostaCriterioZ = z.object({
  id: z.string(),
  nome: z.string(),
  descricao: z.string().nullable(),
  ativo: z.boolean(),
  ordem: z.number().int(),
});
export const respostaListaCriterios = z.object({ itens: z.array(respostaCriterioZ) });
export const respostaCriterio = respostaCriterioZ;

const respostaParcelaZ = z.object({ campo: z.string(), valor: z.string(), pontos: z.number() });
const respostaNotaZ = z.object({
  id: z.string(),
  regraVersao: z.number().int(),
  total: z.number(),
  parcelas: z.array(respostaParcelaZ),
  calculadaEm: z.string(),
  atorId: z.string(),
});
const respostaRegraZ = z.object({
  id: z.string(),
  versao: z.number().int(),
  ativa: z.boolean(),
  pesos: pesosRegraNota,
  bonusMorno: z.number().int(),
  criadaEm: z.string(),
  criadaPor: z.string(),
});
export const respostaRegraNota = respostaRegraZ;
export const respostaRegraNotaAtiva = respostaRegraZ.nullable();
export const respostaListaRegrasNota = z.object({ itens: z.array(respostaRegraZ) });

const respostaMarcacaoZ = z.object({
  criterioId: z.string(),
  criterioNome: z.string(),
  criterioAtivo: z.boolean(),
  valor: z.enum(VALORES_MARCACAO_API),
  observacao: z.string().nullable(),
  atualizadoEm: z.string(),
});
const respostaEntrevistaZ = z.object({
  id: z.string(),
  realizadaEm: z.string(),
  entrevistadorId: z.string(),
  anotacoes: z.string(),
  registradaEm: z.string(),
});
const respostaDecisaoZ = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_DECISAO_API),
  motivo: z.string().nullable(),
  contaIds: z.array(z.string()),
  atorId: z.string(),
  decididaEm: z.string(),
});
const respostaLiberacaoZ = z.object({
  confirmadaPor: z.string(),
  confirmadaEm: z.string(),
});
export const respostaAvaliacao = z.object({
  id: z.string(),
  leadId: z.string(),
  estado: z.enum(ESTADOS_AVALIACAO_API),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
  marcacoes: z.array(respostaMarcacaoZ),
  historico: z.array(
    z.object({
      de: z.enum(ESTADOS_AVALIACAO_API).nullable(),
      para: z.enum(ESTADOS_AVALIACAO_API),
      atorId: z.string(),
      ocorridoEm: z.string(),
    }),
  ),
  notas: z.array(respostaNotaZ),
  entrevistas: z.array(respostaEntrevistaZ),
  decisoes: z.array(respostaDecisaoZ),
  liberacao: respostaLiberacaoZ.nullable(),
});
/** `GET /avaliacoes/:leadId` responde `null` enquanto a avaliação não foi aberta. */
export const respostaAvaliacaoOuNula = respostaAvaliacao.nullable();

export const respostaListaContasParceiro = z.object({
  itens: z.array(z.object({ id: z.string(), nome: z.string(), codigoFrente: z.string().nullable() })),
});
