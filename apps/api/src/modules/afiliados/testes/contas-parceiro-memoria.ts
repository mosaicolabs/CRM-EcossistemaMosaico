import { novoId, type Id } from "@mosaico-crm/kernel";
import type { ContasDeParceiro } from "../casos-de-uso/portas.js";

/** Contas do catálogo, em memória: as de PARCEIRO e as internas (que nunca entram no direcionamento). */
export class ContasDeParceiroEmMemoria implements ContasDeParceiro {
  private readonly parceiras = new Set<Id>();
  private readonly internas = new Set<Id>();

  adicionarParceira(id: Id = novoId()): Id {
    this.parceiras.add(id);
    return id;
  }

  adicionarInterna(id: Id = novoId()): Id {
    this.internas.add(id);
    return id;
  }

  async parceirasAtivas(ids: readonly Id[]): Promise<Id[]> {
    return [...new Set(ids)].filter((id) => this.parceiras.has(id));
  }
}
