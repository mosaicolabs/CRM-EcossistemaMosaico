import type { Id } from "@mosaico-crm/kernel";
import type { TempoReal } from "../casos-de-uso/portas.js";
import type { MensagemTempoReal } from "../dominio/tempo-real.js";

/** Tempo real que só registra o que foi publicado. */
export class TempoRealEmMemoria implements TempoReal {
  readonly publicadas: Array<{ usuarioId: Id } & MensagemTempoReal> = [];
  falhar: Error | null = null;

  async publicar(usuarioId: Id, mensagem: MensagemTempoReal): Promise<void> {
    if (this.falhar) throw this.falhar;
    this.publicadas.push({ usuarioId, ...mensagem });
  }
}
