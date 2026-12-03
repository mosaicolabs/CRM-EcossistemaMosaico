import type { Lead } from "../dominio/lead.js";
import type { AtorAtendimento, AutorizacaoAtendimento } from "./portas.js";

/**
 * Quem pode mexer no lead (mover etapa). Por ora: o CEO ativo, ou o responsável pelo lead se ele
 * trabalha leads daquela conta. A Tarefa G estende esta função com a visibilidade por fila e
 * carteira; os casos de uso só chamam aqui. Quem não pode recebe `NAO_ENCONTRADO` (não revela
 * que o lead existe).
 */
export function podeMexerNoLead(autorizacao: AutorizacaoAtendimento, ator: AtorAtendimento, lead: Lead): boolean {
  if (autorizacao.ehCeoAtivo(ator)) return true;
  return lead.responsavelId === ator.id && autorizacao.podeTrabalharLeadsDaConta(ator, lead.contaId);
}
