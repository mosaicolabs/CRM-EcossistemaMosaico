import type { Id } from "@mosaico-crm/kernel";
import type { VerificadorDeFila } from "../casos-de-uso/portas.js";

/** Verificador de teste: as filas com responsável ativo são as marcadas; registra as consultas. */
export class VerificadorDeFilaEmMemoria implements VerificadorDeFila {
  readonly consultas: Id[] = [];
  /** Jornada e conta da chave informadas em cada consulta (mesma ordem de `consultas`). */
  readonly destinos: Array<Parameters<VerificadorDeFila["temResponsavelAtivo"]>[1]> = [];
  private readonly comResponsavel = new Set<Id>();

  definirResponsavelAtivo(filaId: Id, tem: boolean): void {
    if (tem) this.comResponsavel.add(filaId);
    else this.comResponsavel.delete(filaId);
  }

  async temResponsavelAtivo(
    filaId: Id,
    destino: Parameters<VerificadorDeFila["temResponsavelAtivo"]>[1],
  ): Promise<boolean> {
    this.consultas.push(filaId);
    this.destinos.push(destino);
    return this.comResponsavel.has(filaId);
  }
}
