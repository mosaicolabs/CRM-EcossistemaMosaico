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

/** Vendas REGISTRADAS da conta no período (só números: sem lead, sem nome, sem contato). */
export const respostaTotalVendasPortal = z.strictObject({
  quantidade: contagemPortal,
  valorCentavos: contagemPortal,
});

/** `GET /resumo`: números do período (todos os leads da conta), vendas e as landings da conta. */
export const respostaResumoPortal = z.strictObject({
  periodo: periodoPortal,
  anterior: periodoPortal,
  funil: z.array(respostaLinhaFunilPortal),
  vendas: respostaTotalVendasPortal,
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

/**
 * Etapa do funil do próprio lead, em ordem (plano 006, Tarefa G). Sem dado pessoal: só id, nome e
 * categoria. Lead encerrado (GANHO ou PERDIDO) não oferece mover nem vender no portal.
 */
export const respostaEtapaPortal = z.strictObject({
  id: z.string(),
  nome: z.string(),
  categoria: z.enum(CATEGORIAS_BASE_API),
});
export type EtapaPortal = z.infer<typeof respostaEtapaPortal>;

/**
 * Detalhe de um lead entregue: a lista mais as respostas do formulário e as etapas do funil do lead.
 * Nunca "possível mesmo contato".
 */
export const respostaLeadPortalDetalhe = respostaLeadPortalItem.extend({
  respostas: z.unknown().nullable(),
  etapas: z.array(respostaEtapaPortal),
});
export type LeadPortalDetalhe = z.infer<typeof respostaLeadPortalDetalhe>;

export const respostaListaLeadsPortal = z.strictObject({
  itens: z.array(respostaLeadPortalItem),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type ListaLeadsPortal = z.infer<typeof respostaListaLeadsPortal>;

// ---------------------------------------------------------------------------------------------
// Ações do parceiro (plano 006, Tarefa C): mover a etapa e registrar venda. A conta vem da sessão;
// o corpo traz só o lead (URL), a etapa e o valor. Motivo de perda: texto livre (nunca em log).

/** `POST /leads/:id/etapa`: nível 3. Ganho exige valor (use `/venda`); perder exige o motivo. */
export const corpoMoverEtapaPortal = z.strictObject({
  etapaId: idPortal,
  motivoPerda: z.string().max(500).optional(),
});
export type CorpoMoverEtapaPortal = z.infer<typeof corpoMoverEtapaPortal>;

/** `POST /leads/:id/venda`: nível 3. O valor é validado no domínio (inteiro maior que zero, em centavos). */
export const corpoRegistrarVendaPortal = z.strictObject({
  etapaGanhoId: idPortal,
  valorCentavos: z.number().int().optional(),
});
export type CorpoRegistrarVendaPortal = z.infer<typeof corpoRegistrarVendaPortal>;

export const respostaMoverEtapaPortal = z.strictObject({
  leadId: z.string(),
  etapaId: z.string(),
  categoria: z.enum(CATEGORIAS_BASE_API),
  estado: z.enum(["ABERTO", "GANHO", "PERDIDO"]),
});
export type RespostaMoverEtapaPortal = z.infer<typeof respostaMoverEtapaPortal>;

export const respostaRegistrarVendaPortal = z.strictObject({
  leadId: z.string(),
  vendaId: z.string(),
  valorCentavos: z.number().int(),
});
export type RespostaRegistrarVendaPortal = z.infer<typeof respostaRegistrarVendaPortal>;

/** `GET /vendas` (todos os níveis): as vendas REGISTRADAS da conta no período. Sem dado pessoal. */
export const consultaVendasPortal = z.strictObject({
  inicio: dataLocalPortal,
  fim: dataLocalPortal,
  limite: z.coerce.number().int().min(1).max(50).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export const respostaVendaPortalItem = z.strictObject({
  id: z.string(),
  origem: z.enum(["PORTAL", "GESTOR", "CONTRATO_SERVICO", "SISTEMA_COMERCIAL"]),
  valorCentavos: z.number().int(),
  registradaEm: z.iso.datetime(),
});
export type VendaPortalItem = z.infer<typeof respostaVendaPortalItem>;

export const respostaVendasPortal = z.strictObject({
  periodo: periodoPortal,
  quantidade: contagemPortal,
  valorCentavos: contagemPortal,
  itens: z.array(respostaVendaPortalItem),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type ListaVendasPortal = z.infer<typeof respostaVendasPortal>;

// ---------------------------------------------------------------------------------------------
// Avisos ao parceiro (plano 006, Tarefa D): `GET /avisos` e `POST /avisos/:id/lido`. Dois esquemas
// fechados por nível: o nível 1 NÃO tem `leadId` (a API nem ensina o campo). Aviso de lead novo
// não traz `leadId` em nenhum nível (o lead ainda não foi entregue).

const respostaAvisoPortalBase = z.strictObject({
  id: idPortal,
  tipo: z.enum(["LEAD_NOVO", "LEAD_ENTREGUE"]),
  criadoEm: z.iso.datetime(),
  lidoEm: z.iso.datetime().nullable(),
});

export const respostaAvisoPortalNivel1 = respostaAvisoPortalBase;
export const respostaAvisoPortalNivel23 = respostaAvisoPortalBase.extend({ leadId: idPortal.optional() });

const respostaListaAvisosPortalBase = {
  total: z.number().int().min(0),
  naoLidos: z.number().int().min(0),
  limite: z.number().int().min(1),
  deslocamento: z.number().int().min(0),
};

export const respostaListaAvisosPortalNivel1 = z.strictObject({
  itens: z.array(respostaAvisoPortalNivel1),
  ...respostaListaAvisosPortalBase,
});
export const respostaListaAvisosPortalNivel23 = z.strictObject({
  itens: z.array(respostaAvisoPortalNivel23),
  ...respostaListaAvisosPortalBase,
});
