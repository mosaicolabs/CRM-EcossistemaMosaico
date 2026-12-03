import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { ETAPA_ALTERADA, LEAD_ATRIBUIDO, LEAD_NA_RESERVA, PRAZO_ESTOURADO } from "../dominio/eventos.js";

const semEfeito: ManipuladorDeEvento = async () => {
  // Sem efeito por enquanto (ver comentário de `criarManipuladoresAtendimento`).
};

/**
 * Manipuladores do outbox do módulo `atendimento`. Os eventos ainda não têm consumidor: o
 * `EtapaAlterada` (linha do tempo, painel e portal) e o `LeadAtribuido`, o `LeadNaReserva` e o
 * `PrazoEstourado` (avisos internos, Tarefa H). O manipulador só reconhece o evento, para ele não
 * virar FALHOU por falta de manipulador. A Tarefa H troca estes pelos consumidores reais; os
 * eventos já marcados PROCESSADO não são reprocessados (o histórico fica na auditoria).
 */
export function criarManipuladoresAtendimento(): Record<string, ManipuladorDeEvento> {
  return {
    [ETAPA_ALTERADA]: semEfeito,
    [LEAD_ATRIBUIDO]: semEfeito,
    [LEAD_NA_RESERVA]: semEfeito,
    [PRAZO_ESTOURADO]: semEfeito,
  };
}
