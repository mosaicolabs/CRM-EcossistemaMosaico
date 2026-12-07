import type { Id } from "@mosaico-crm/kernel";
import type { NivelPortal } from "../dominio/entrega.js";
import type { ContasDoCatalogo } from "../casos-de-uso/portas.js";

/** Contas do catálogo de teste: só as adicionadas existem. O nível do portal é ajustável (D10). */
export class ContasEmMemoria implements ContasDoCatalogo {
  private readonly ids = new Set<Id>();
  private readonly niveis = new Map<Id, NivelPortal>();

  adicionar(id: Id, nivel?: NivelPortal): void {
    this.ids.add(id);
    if (nivel) this.niveis.set(id, nivel);
  }

  /** Troca o nível da conta (ex.: o CEO rebaixa de 3 para 2 no teste de controle da etapa). */
  definirNivel(id: Id, nivel: NivelPortal): void {
    this.niveis.set(id, nivel);
  }

  async existe(contaId: Id): Promise<boolean> {
    return this.ids.has(contaId);
  }

  async nivelPortal(contaId: Id): Promise<NivelPortal | null> {
    return this.niveis.get(contaId) ?? null;
  }
}
