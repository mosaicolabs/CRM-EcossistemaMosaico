import type { Id } from "@mosaico-crm/kernel";
import type { ChavesDoCatalogo, DestinoDeChaveAtiva } from "../casos-de-uso/portas.js";

/** Chaves ativas do catálogo de teste, por fila. */
export class ChavesEmMemoria implements ChavesDoCatalogo {
  private readonly porFila = new Map<Id, DestinoDeChaveAtiva[]>();

  ativar(filaId: Id, destino: DestinoDeChaveAtiva): void {
    this.porFila.set(filaId, [...(this.porFila.get(filaId) ?? []), destino]);
  }

  desativarTodas(filaId: Id): void {
    this.porFila.delete(filaId);
  }

  async ativasDaFila(filaId: Id): Promise<DestinoDeChaveAtiva[]> {
    return [...(this.porFila.get(filaId) ?? [])];
  }
}
