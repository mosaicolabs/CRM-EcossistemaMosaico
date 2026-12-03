import type { VerificadorDeFila } from "../casos-de-uso/portas.js";

/**
 * Adaptador provisório até a Tarefa C (módulo `atendimento`) ligar o real: nenhuma fila tem
 * responsável ativo, então nenhuma chave pode ser ativada (falha fechada).
 */
export class VerificadorDeFilaFechado implements VerificadorDeFila {
  async temResponsavelAtivo(): Promise<boolean> {
    return false;
  }
}
