import { novoId, type Id, type Relogio } from "@mosaico-crm/kernel";

/** Tipos de aviso ao parceiro (plano 006, Tarefa D). `LEAD_NOVO` é a chegada; `LEAD_ENTREGUE` a entrega. */
export const TIPOS_AVISO_PORTAL = ["LEAD_NOVO", "LEAD_ENTREGUE"] as const;
export type TipoAvisoPortal = (typeof TIPOS_AVISO_PORTAL)[number];

/** Canais de aviso ao parceiro. O canal `CRM` continua sendo o dos avisos internos. */
export const CANAIS_AVISO_PARCEIRO = ["PORTAL", "EMAIL"] as const;
export type CanalAvisoParceiro = (typeof CANAIS_AVISO_PARCEIRO)[number];

/**
 * Aviso no portal, destinado à conta de portal (não ao usuário do CRM). Só ids, tipo e datas. O
 * `leadId` fica guardado, mas a API só o entrega conforme o nível (`corte-por-nivel.ts`).
 */
export interface AvisoPortal {
  id: Id;
  contaPortalId: Id;
  tipo: TipoAvisoPortal;
  leadId: Id;
  eventoId: Id;
  criadoEm: Date;
  lidoEm: Date | null;
}

export function novoAvisoPortal(
  dados: { contaPortalId: Id; tipo: TipoAvisoPortal; leadId: Id; eventoId: Id },
  relogio: Relogio,
): AvisoPortal {
  return { id: novoId(), ...dados, criadoEm: relogio.agora(), lidoEm: null };
}
