import type { Id } from "@mosaico-crm/kernel";
import type { CampanhasDoCatalogo } from "../casos-de-uso/portas.js";

/** Campanhas do catálogo de teste: campanha → conta dona. */
export class CampanhasEmMemoria implements CampanhasDoCatalogo {
  private readonly contaPorCampanha = new Map<Id, Id>();

  adicionar(campanhaId: Id, contaId: Id): void {
    this.contaPorCampanha.set(campanhaId, contaId);
  }

  async contaDaCampanha(campanhaId: Id): Promise<Id | null> {
    return this.contaPorCampanha.get(campanhaId) ?? null;
  }
}
