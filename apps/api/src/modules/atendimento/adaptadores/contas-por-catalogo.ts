import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { RepositorioCatalogo } from "../../catalogo/index.js";
import type { NivelPortal } from "../dominio/entrega.js";
import type { ContasDoCatalogo } from "../casos-de-uso/portas.js";

/** Contas do catálogo, lidas pelo repositório exportado no index do `catalogo`. */
export class ContasPorCatalogo implements ContasDoCatalogo {
  constructor(private readonly catalogo: Pick<RepositorioCatalogo, "buscarConta">) {}

  async existe(contaId: Id, tx?: Transacao): Promise<boolean> {
    return (await this.catalogo.buscarConta(contaId, tx)) !== null;
  }

  /** Nível do portal lido na hora (plano 006, D10: rebaixar a conta devolve o controle à Mosaico). */
  async nivelPortal(contaId: Id, tx?: Transacao): Promise<NivelPortal | null> {
    const conta = await this.catalogo.buscarConta(contaId, tx);
    return conta?.nivelPortal ?? null;
  }
}
