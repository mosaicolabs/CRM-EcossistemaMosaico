import { novoId, type Id, type Relogio } from "@mosaico-crm/kernel";

/** Canais de aviso. Só o `CRM` existe na Fase 1; e-mail e WhatsApp chegam em T3.5 e T4.6. */
export const CANAIS_AVISO = ["CRM"] as const;
export type CanalAviso = (typeof CANAIS_AVISO)[number];

/** Modelos de aviso do canal `CRM` (T1.8). */
export const TIPOS_AVISO = ["LEAD_ATRIBUIDO", "PRAZO_ESTOURADO", "LEAD_NA_RESERVA", "LEAD_REENVIADO", "AFILIADO_APROVADO"] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

/**
 * Aviso interno para um usuário. Só ids e o tipo: nome, contato e etapa do lead são lidos pela
 * API do atendimento, com a visibilidade de quem lê. O par (`eventoId`, `usuarioId`) é único: o
 * outbox pode repetir a entrega sem duplicar o aviso.
 */
export interface Aviso {
  id: Id;
  usuarioId: Id;
  canal: CanalAviso;
  tipo: TipoAviso;
  leadId: Id;
  eventoId: Id;
  criadoEm: Date;
  lidoEm: Date | null;
}

export function novoAviso(
  dados: { usuarioId: Id; tipo: TipoAviso; leadId: Id; eventoId: Id },
  relogio: Relogio,
): Aviso {
  return { id: novoId(), canal: "CRM", ...dados, criadoEm: relogio.agora(), lidoEm: null };
}
