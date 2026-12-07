import type { AfiliadoParaLiberar, SistemaComercial } from "../dominio/sistema-comercial.js";

/** Sistema Comercial de teste: guarda só as chamadas (ids), sem rede. */
export class SistemaComercialEmMemoria implements SistemaComercial {
  readonly chamadas: AfiliadoParaLiberar[] = [];

  async liberarAfiliado(afiliado: AfiliadoParaLiberar): Promise<{ registrado: true }> {
    this.chamadas.push({ avaliacaoId: afiliado.avaliacaoId, leadId: afiliado.leadId, contaIds: [...afiliado.contaIds] });
    return { registrado: true };
  }
}
