import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { LEAD_RECEBIDO } from "../dominio/eventos.js";

const semEfeito: ManipuladorDeEvento = async () => {
  // Sem efeito por enquanto: a Tarefa H liga os avisos internos ao `LeadRecebido`.
};

/**
 * Manipuladores do outbox do módulo `captacao`. O `LeadRecebido` ainda não tem consumidor; o
 * manipulador só o reconhece, para ele não virar FALHOU por falta de manipulador.
 */
export function criarManipuladoresCaptacao(): Record<string, ManipuladorDeEvento> {
  return { [LEAD_RECEBIDO]: semEfeito };
}
