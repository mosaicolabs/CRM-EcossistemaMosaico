import { z } from "zod";
import { NIVEIS_PORTAL_API } from "./catalogo.js";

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
