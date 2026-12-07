import type { SistemaComercial } from "../dominio/sistema-comercial.js";

/**
 * Adaptador manual do Sistema Comercial (plano 005, Tarefa D; D13). O admin cria o usuário por fora do
 * CRM e confirma no CRM. Não abre rede e não guarda dado do afiliado: a porta recebe os ids, mas o
 * adaptador não os lê de propósito. A automação é a T7.4, com outro adaptador atrás da mesma porta.
 */
export class SistemaComercialManual implements SistemaComercial {
  async liberarAfiliado(): Promise<{ registrado: true }> {
    return { registrado: true };
  }
}
