import type { Id } from "@mosaico-crm/kernel";
import type { AvisoPortal, TipoAvisoPortal } from "./aviso-portal.js";

/** Níveis do portal (`catalogo.Conta.nivelPortal`), sem importar outro módulo. */
export type NivelAviso = "1_AGREGADO" | "2_LISTA" | "3_STATUS";

/**
 * O que o parceiro vê de um aviso. Nível 1 nunca recebe `leadId`. Aviso de `LEAD_NOVO` também não
 * traz o id: o lead ainda não foi entregue (D8), então nem a referência sai.
 */
export interface AvisoParaParceiro {
  id: Id;
  tipo: TipoAvisoPortal;
  criadoEm: Date;
  lidoEm: Date | null;
  leadId?: Id;
}

export function cortarAvisoPortal(aviso: AvisoPortal, nivel: NivelAviso): AvisoParaParceiro {
  const base: AvisoParaParceiro = { id: aviso.id, tipo: aviso.tipo, criadoEm: aviso.criadoEm, lidoEm: aviso.lidoEm };
  const verLead = nivel !== "1_AGREGADO" && aviso.tipo === "LEAD_ENTREGUE";
  return verLead ? { ...base, leadId: aviso.leadId } : base;
}
