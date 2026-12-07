import { novoId, type Id } from "@mosaico-crm/kernel";
import type { ContasDeParceiro } from "../casos-de-uso/portas.js";

/** Contas do catálogo, em memória: as de PARCEIRO e as internas (que nunca entram no direcionamento). */
export class ContasDeParceiroEmMemoria implements ContasDeParceiro {
  private readonly parceiras = new Map<Id, { nome: string; codigoFrente: string | null }>();
  private readonly internas = new Set<Id>();

  adicionarParceira(id: Id = novoId(), dados: { nome?: string; codigoFrente?: string | null } = {}): Id {
    this.parceiras.set(id, { nome: dados.nome ?? "Parceira EXEMPLO FICTÍCIO", codigoFrente: dados.codigoFrente ?? null });
    return id;
  }

  adicionarInterna(id: Id = novoId()): Id {
    this.internas.add(id);
    return id;
  }

  async parceirasAtivas(ids: readonly Id[]): Promise<Id[]> {
    return [...new Set(ids)].filter((id) => this.parceiras.has(id));
  }

  async listarParceiras(): Promise<{ id: Id; nome: string; codigoFrente: string | null }[]> {
    return [...this.parceiras].map(([id, d]) => ({ id, ...d })).sort((a, b) => a.nome.localeCompare(b.nome));
  }
}
