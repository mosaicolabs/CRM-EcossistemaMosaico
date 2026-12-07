import { z } from "zod";
import { NIVEIS_PORTAL_API } from "./catalogo.js";
import { CATEGORIAS_BASE_API } from "./funis.js";

/** Níveis do portal (`catalogo.Conta.nivelPortal`) vêm do catálogo: definidos pelo CEO, nunca pelo token. */
export const ESTADOS_CONTA_PORTAL_API = ["CONVIDADA", "ATIVA", "BLOQUEADA"] as const;

const id = z.uuid();

/** `GET /api/portal/v1/sessao`: a conta e o nível atuais do catálogo. Sem e-mail. */
export const respostaSessaoPortal = z.object({
  contaId: z.string(),
  nomeConta: z.string(),
  nivel: z.enum(NIVEIS_PORTAL_API),
});
export type RespostaSessaoPortal = z.infer<typeof respostaSessaoPortal>;

/** Situação de uma conta de portal no CRM. O e-mail sai só mascarado (`c***@d***.com.br`). */
export const respostaContaPortal = z.object({
  contaId: z.string(),
  estado: z.enum(ESTADOS_CONTA_PORTAL_API),
  emailMascarado: z.string(),
});
export type RespostaContaPortal = z.infer<typeof respostaContaPortal>;

export const respostaListaContasPortal = z.array(respostaContaPortal);
export type RespostaListaContasPortal = z.infer<typeof respostaListaContasPortal>;

/** Convite de portal: estrito, o e-mail é o da empresa e a conta precisa ser de PARCEIRO. */
export const corpoConvidarContaPortal = z.strictObject({
  contaId: id,
  email: z.string().max(254),
});
export type CorpoConvidarContaPortal = z.infer<typeof corpoConvidarContaPortal>;

export const paramsContaPortal = z.strictObject({ contaId: id });
export type ParamsContaPortal = z.infer<typeof paramsContaPortal>;

// ---------------------------------------------------------------------------------------------
// Parceiros (plano 006, Tarefa B): leituras do portal em `/api/portal/v1`. Sem `contaId` no corpo
// nem na URL do cliente: a conta vem da sessão. `contaId` na query só serve para conferir: de outra
// conta responde 404 (igual a um id inexistente).

const dataLocalPortal = z.iso.date();
const idPortal = z.uuid();

/** Período fechado de datas locais (America/Sao_Paulo) e filtros do próprio parceiro. */
const filtrosPortal = {
  inicio: dataLocalPortal,
  fim: dataLocalPortal,
  campanhaId: idPortal.optional(),
  nichoId: idPortal.optional(),
  contaId: idPortal.optional(),
};

/** `GET /resumo` e `GET /funil` (nível 1, todos os níveis). */
export const consultaResumoPortal = z.strictObject(filtrosPortal);
export const consultaFunilPortal = z.strictObject(filtrosPortal);

/** `GET /leads` (níveis 2 e 3). A lista filtra pela data de ENTREGA (`entregueEm`) no período. */
export const consultaLeadsPortal = z.strictObject({
  ...filtrosPortal,
  limite: z.coerce.number().int().min(1).max(50).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export const paramsLeadPortal = z.strictObject({ id: idPortal });

// Respostas de NÍVEL 1: esquemas fechados (`strictObject`) e SEM campos pessoais. As rotas
// validam a saída com estes esquemas antes de responder; um campo a mais falha aqui, não no cliente.

const periodoPortal = z.strictObject({ inicio: dataLocalPortal, fim: dataLocalPortal });

const contagemPortal = z.number().int().min(0);

export const respostaNumerosPortal = z.strictObject({
  entradas: contagemPortal,
  novos: contagemPortal,
  emAndamento: contagemPortal,
  ganhos: contagemPortal,
  perdidos: contagemPortal,
  /** Ganhos ÷ entradas (0 a 1). `null` sem entradas. */
  conversao: z.number().min(0).max(1).nullable(),
});

export const respostaLinhaFunilPortal = z.strictObject({
  /** Campanha do agrupamento por campanha; `null` no resumo (uma linha agregada). */
  chave: z.strictObject({ id: z.string(), nome: z.string() }).nullable(),
  atual: respostaNumerosPortal,
  anterior: respostaNumerosPortal,
});

export const respostaLandingPortal = z.strictObject({
  id: z.string(),
  nome: z.string(),
  subdominio: z.string().nullable(),
  /** Acessos das landings chegam na Fase 5 [PENDENTE: chega com a Fase 5]. */
  acessos: z.null(),
});

/** `GET /resumo`: números do período (todos os leads da conta) e as landings da conta. */
export const respostaResumoPortal = z.strictObject({
  periodo: periodoPortal,
  anterior: periodoPortal,
  funil: z.array(respostaLinhaFunilPortal),
  landings: z.array(respostaLandingPortal),
});
export type ResumoPortal = z.infer<typeof respostaResumoPortal>;

/** `GET /funil`: uma linha por campanha da conta (ou só a escolhida). */
export const respostaFunilPortal = z.strictObject({
  periodo: periodoPortal,
  anterior: periodoPortal,
  agrupamento: z.literal("campanha"),
  linhas: z.array(respostaLinhaFunilPortal),
});
export type FunilPortal = z.infer<typeof respostaFunilPortal>;

export type LandingPortal = z.infer<typeof respostaLandingPortal>;

export const respostaLandingsPortal = z.strictObject({ itens: z.array(respostaLandingPortal) });

// Respostas de níveis 2 e 3: a lista traz o dado pessoal do lead entregue (nome, telefone, e-mail).

export const respostaLeadPortalItem = z.strictObject({
  id: z.string(),
  nome: z.string().nullable(),
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  etapa: z.strictObject({ id: z.string(), nome: z.string(), categoria: z.enum(CATEGORIAS_BASE_API) }),
  campanha: z.string().nullable(),
  nicho: z.string().nullable(),
  entregueEm: z.iso.datetime(),
});
export type LeadPortalItem = z.infer<typeof respostaLeadPortalItem>;

/** Detalhe de um lead entregue: a lista mais as respostas do formulário. Nunca "possível mesmo contato". */
export const respostaLeadPortalDetalhe = respostaLeadPortalItem.extend({
  respostas: z.unknown().nullable(),
});
export type LeadPortalDetalhe = z.infer<typeof respostaLeadPortalDetalhe>;

export const respostaListaLeadsPortal = z.strictObject({
  itens: z.array(respostaLeadPortalItem),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type ListaLeadsPortal = z.infer<typeof respostaListaLeadsPortal>;
