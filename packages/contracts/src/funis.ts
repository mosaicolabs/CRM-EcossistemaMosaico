import { z } from "zod";
import { limiteMaximoListagem } from "./acesso.js";
import { JORNADAS_API } from "./catalogo.js";
import { proximaAcaoApi } from "./tarefas.js";

/**
 * Contratos de funis e etapas (`/api/crm/v1/atendimento/funis*`, só CEO) e do movimento de etapa
 * do lead (`/api/crm/v1/atendimento/leads/:id/etapa`). Corpos estritos: campo extra é recusado.
 * Toda etapa tem `categoriaBase` (NOVO, EM_ANDAMENTO, GANHO, PERDIDO); perder exige `motivo`.
 */

export const CATEGORIAS_BASE_API = ["NOVO", "EM_ANDAMENTO", "GANHO", "PERDIDO"] as const;
export const ESCOPOS_FUNIL_API = ["PADRAO", "CONTA", "CAMPANHA"] as const;
export const ESTADOS_LEAD_API = ["ABERTO", "GANHO", "PERDIDO"] as const;
export const LIMITE_MOTIVO_PERDA_API = 500;

const id = z.uuid();
const nomeFunil = z.string().max(120);
const nomeEtapa = z.string().max(80);
const categoriaBase = z.enum(CATEGORIAS_BASE_API);
const ordem = z.number().int().min(0).max(1000);
const motivo = z.string().max(LIMITE_MOTIVO_PERDA_API);

export const paramsFunil = z.strictObject({ id });
export const paramsEtapa = z.strictObject({ id, etapaId: id });
export const paramsLead = z.strictObject({ id });
export const consultaListarFunis = z.strictObject({
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

/** Funil próprio: da conta (`contaId`) ou da campanha (`campanhaId`; a conta vem da campanha). */
export const corpoCriarFunil = z.discriminatedUnion("escopo", [
  z.strictObject({ escopo: z.literal("CONTA"), contaId: id, nome: nomeFunil.optional() }),
  z.strictObject({ escopo: z.literal("CAMPANHA"), campanhaId: id, nome: nomeFunil.optional() }),
]);
export const corpoRenomearFunil = z.strictObject({ nome: nomeFunil });
export const corpoCriarEtapa = z.strictObject({ nome: nomeEtapa, categoriaBase, ordem: ordem.optional() });
export const corpoAlterarEtapa = z
  .strictObject({
    nome: nomeEtapa.optional(),
    categoriaBase: categoriaBase.optional(),
    ordem: ordem.optional(),
    /** Só `false`: aprova a etapa (deixa de ser EXEMPLO FICTÍCIO). */
    exemploFicticio: z.literal(false).optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });
export const corpoExcluirEtapa = z.strictObject({ destinoEtapaId: id.optional(), motivo: motivo.optional() });
/** `proxima` é obrigatória ao reabrir um lead GANHO/PERDIDO (T1.6); nos outros casos, ignorada. */
export const corpoMoverEtapa = z.strictObject({ etapaId: id, motivo: motivo.optional(), proxima: proximaAcaoApi.optional() });

/**
 * `POST /leads/:id/entregar` (plano 006, Tarefa C): a entrega troca a próxima ação por um
 * acompanhamento que vence em `acompanharEm` (futuro; a regra do prazo fica no domínio).
 */
export const corpoEntregarLead = z.strictObject({ acompanharEm: z.iso.datetime({ offset: true }) });

/** Resposta de `POST /leads/:id/entregar`: o id e a marca da entrega (sem dado pessoal). */
export const respostaEntregarLead = z.object({
  id: z.string(),
  entregueEm: z.string().nullable(),
  entreguePorId: z.string().nullable(),
});

/**
 * `POST /leads/:id/corrigir-etapa`: correção do gestor. O motivo é obrigatório (a regra fica no
 * caso de uso, que responde VALIDACAO com `campo: "motivoCorrecao"`); só vai para o movimento.
 */
export const corpoCorrigirEtapa = z.strictObject({
  etapaId: id,
  motivoCorrecao: motivo,
  proxima: proximaAcaoApi.optional(),
});

/** Resposta de `POST /leads/:id/etapa`. */
export const respostaMoverEtapa = z.object({
  id: z.string(),
  jornada: z.string(),
  funilId: z.string(),
  etapaId: z.string(),
  categoriaBase,
  estado: z.enum(ESTADOS_LEAD_API),
});

export const respostaEtapa = z.object({
  id: z.string(),
  funilId: z.string(),
  nome: z.string(),
  categoriaBase,
  ordem: z.number().int(),
  exemploFicticio: z.boolean(),
});
export const respostaFunil = z.object({
  id: z.string(),
  nome: z.string(),
  escopo: z.enum(ESCOPOS_FUNIL_API),
  contaId: z.string().nullable(),
  campanhaId: z.string().nullable(),
  etapas: z.array(respostaEtapa),
});
export const respostaListaFunis = z.object({
  itens: z.array(respostaFunil),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export const respostaExcluirEtapa = z.object({ leadsMovidos: z.number().int() });
/** Resultado do movimento: só ids, categoria e estado (o motivo não volta). */
export const respostaLeadEtapa = z.object({
  id: z.string(),
  jornada: z.enum(JORNADAS_API),
  funilId: z.string(),
  etapaId: z.string(),
  categoriaBase,
  estado: z.enum(ESTADOS_LEAD_API),
});

export type RespostaEtapa = z.infer<typeof respostaEtapa>;
export type RespostaFunil = z.infer<typeof respostaFunil>;
export type RespostaLeadEtapa = z.infer<typeof respostaLeadEtapa>;
export type CorpoCriarFunil = z.infer<typeof corpoCriarFunil>;
export type CorpoCriarEtapa = z.infer<typeof corpoCriarEtapa>;
export type CorpoAlterarEtapa = z.infer<typeof corpoAlterarEtapa>;
export type CorpoExcluirEtapa = z.infer<typeof corpoExcluirEtapa>;
export type CorpoMoverEtapa = z.infer<typeof corpoMoverEtapa>;
