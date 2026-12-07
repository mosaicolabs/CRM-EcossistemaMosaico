import type { Id } from "@mosaico-crm/kernel";

/** Evento do plano mestre: o afiliado foi aprovado e aguarda a liberação no Sistema Comercial. */
export const AFILIADO_APROVADO = "AfiliadoAprovado";

/** Dados do `AfiliadoAprovado` (D12): só ids. Nunca motivo, anotação, nome ou contato. */
export interface DadosAfiliadoAprovado {
  avaliacaoId: Id;
  leadId: Id;
  /** Contas de parceiro do direcionamento. */
  contaIds: Id[];
}
