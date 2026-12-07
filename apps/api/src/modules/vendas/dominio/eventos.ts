import type { Id } from "@mosaico-crm/kernel";
import type { OrigemVenda } from "./venda.js";

/** Evento do plano 006 (Tarefa C; D12): uma venda foi registrada. Só ids, enum e número. */
export const VENDA_REGISTRADA = "VendaRegistrada";

export interface DadosVendaRegistrada {
  vendaId: Id;
  leadId: Id;
  contaId: Id;
  origem: OrigemVenda;
  valorCentavos: number;
}
