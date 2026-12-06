import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { VerificadorDeFila } from "../../catalogo/index.js";
import type { DestinoDaFila, Filas } from "../casos-de-uso/consultas.js";

/**
 * Adaptador real da porta `VerificadorDeFila` do catálogo: uma chave só ativa se a fila dela está
 * operando (ATIVA, com horário e prazo), atende a jornada e a conta da chave e tem responsável
 * ativo na carteira (`Filas.temResponsavelAtivo`). Lê na transação do catálogo.
 */
export class VerificadorDeFilaPorAtendimento implements VerificadorDeFila {
  constructor(private readonly filas: Pick<Filas<{ id: Id }>, "temResponsavelAtivo">) {}

  temResponsavelAtivo(filaId: Id, destino: DestinoDaFila, tx?: Transacao): Promise<boolean> {
    return this.filas.temResponsavelAtivo(filaId, destino, tx);
  }
}
