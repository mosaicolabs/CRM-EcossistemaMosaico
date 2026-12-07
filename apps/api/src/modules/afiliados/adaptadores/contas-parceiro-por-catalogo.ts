import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { ContasParceiroAtivas } from "../../catalogo/index.js";
import type { ContaParceiraDeParceiro, ContasDeParceiro } from "../casos-de-uso/portas.js";

/** Liga a porta `ContasDeParceiro` à leitura pública do `catalogo` (nunca às tabelas dele). */
export class ContasParceiroPorCatalogo implements ContasDeParceiro {
  constructor(private readonly catalogo: Pick<ContasParceiroAtivas, "porIds" | "listarParceiras">) {}

  async parceirasAtivas(ids: readonly Id[], tx?: Transacao): Promise<Id[]> {
    return (await this.catalogo.porIds(ids, tx)).map((c) => c.id);
  }

  async listarParceiras(): Promise<ContaParceiraDeParceiro[]> {
    return (await this.catalogo.listarParceiras()).map((c) => ({ id: c.id, nome: c.nome, codigoFrente: c.codigoFrente }));
  }
}
