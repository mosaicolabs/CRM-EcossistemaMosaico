import type { Id } from "@mosaico-crm/kernel";
import type { ContasDoCatalogo } from "../casos-de-uso/portas.js";

/** Contas do catálogo de teste: só as adicionadas existem. */
export class ContasEmMemoria implements ContasDoCatalogo {
  private readonly ids = new Set<Id>();

  adicionar(id: Id): void {
    this.ids.add(id);
  }

  async existe(contaId: Id): Promise<boolean> {
    return this.ids.has(contaId);
  }
}
