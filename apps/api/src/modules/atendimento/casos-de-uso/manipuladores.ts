import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { ETAPA_ALTERADA } from "../dominio/eventos.js";

/**
 * Manipuladores do outbox do módulo `atendimento`. O `EtapaAlterada` ainda não tem consumidor
 * (linha do tempo, painel e portal chegam nas tarefas seguintes); o manipulador só reconhece o
 * evento, para ele não virar FALHOU por falta de manipulador. Quem precisar do histórico lê o
 * outbox processado ou a auditoria.
 */
export function criarManipuladoresAtendimento(): Record<string, ManipuladorDeEvento> {
  return {
    [ETAPA_ALTERADA]: async () => {
      // Sem efeito por enquanto (ver comentário acima).
    },
  };
}
