import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { RepositorioCatalogo } from "../../catalogo/index.js";
import type { ChavesDoCatalogo, DestinoDeChaveAtiva } from "../casos-de-uso/portas.js";

/** Chaves ativas da fila, lidas pelo repositório exportado no index do `catalogo`. */
export class ChavesPorCatalogo implements ChavesDoCatalogo {
  constructor(private readonly catalogo: Pick<RepositorioCatalogo, "chavesAtivasDaFila">) {}

  ativasDaFila(filaId: Id, tx?: Transacao): Promise<DestinoDeChaveAtiva[]> {
    return this.catalogo.chavesAtivasDaFila(filaId, tx);
  }
}
