import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";

/**
 * Manipuladores do outbox do módulo `captacao`. O `LeadRecebido` é consumido pelo módulo
 * `notificacoes` (aviso de reenvio em lead encerrado, T1.8); a captação não tem efeito próprio.
 */
export function criarManipuladoresCaptacao(): Record<string, ManipuladorDeEvento> {
  return {};
}
