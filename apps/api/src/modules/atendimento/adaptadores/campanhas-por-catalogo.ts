import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { RepositorioCatalogo } from "../../catalogo/index.js";
import type { CampanhasDoCatalogo } from "../casos-de-uso/portas.js";

/** Campanhas do catálogo, lidas pelo repositório exportado no index do `catalogo`. */
export class CampanhasPorCatalogo implements CampanhasDoCatalogo {
  constructor(private readonly catalogo: Pick<RepositorioCatalogo, "buscarCampanha">) {}

  async contaDaCampanha(campanhaId: Id, tx?: Transacao): Promise<Id | null> {
    return (await this.catalogo.buscarCampanha(campanhaId, tx))?.contaId ?? null;
  }
}
