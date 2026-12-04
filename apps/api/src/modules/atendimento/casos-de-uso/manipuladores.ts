import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { ETAPA_ALTERADA } from "../dominio/eventos.js";

const semEfeito: ManipuladorDeEvento = async () => {
  // Sem efeito por enquanto (ver comentário de `criarManipuladoresAtendimento`).
};

/**
 * Manipuladores do outbox do módulo `atendimento`. O `EtapaAlterada` ainda não tem consumidor
 * (linha do tempo, painel e portal): o manipulador só o reconhece, para ele não virar FALHOU por
 * falta de manipulador. `LeadAtribuido`, `LeadNaReserva` e `PrazoEstourado` são consumidos pelo
 * módulo `notificacoes` (avisos internos, T1.8).
 */
export function criarManipuladoresAtendimento(): Record<string, ManipuladorDeEvento> {
  return { [ETAPA_ALTERADA]: semEfeito };
}
