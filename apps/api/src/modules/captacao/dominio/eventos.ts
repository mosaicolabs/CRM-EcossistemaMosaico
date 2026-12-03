import type { Id } from "@mosaico-crm/kernel";
import type { Jornada } from "./tipos.js";

/** Emitido a cada envio aceito pela porta pública (lead novo ou reenvio que virou histórico). */
export const LEAD_RECEBIDO = "LeadRecebido";

/** Só ids, enums e booleanos: nunca nome, telefone, e-mail ou texto do formulário. */
export interface DadosLeadRecebido {
  reciboId: Id;
  leadId: Id;
  chaveId: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  /** `false` quando o envio virou histórico de um lead existente (D6). */
  novoLead: boolean;
}
