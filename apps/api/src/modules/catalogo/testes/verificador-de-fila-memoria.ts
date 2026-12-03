import type { Id } from "@mosaico-crm/kernel";
import type { VerificadorDeFila } from "../casos-de-uso/portas.js";

/** Verificador de teste: as filas com responsável ativo são as marcadas; registra as consultas. */
export class VerificadorDeFilaEmMemoria implements VerificadorDeFila {
  readonly consultas: Id[] = [];
  private readonly comResponsavel = new Set<Id>();

  definirResponsavelAtivo(filaId: Id, tem: boolean): void {
    if (tem) this.comResponsavel.add(filaId);
    else this.comResponsavel.delete(filaId);
  }

  async temResponsavelAtivo(filaId: Id): Promise<boolean> {
    this.consultas.push(filaId);
    return this.comResponsavel.has(filaId);
  }
}
