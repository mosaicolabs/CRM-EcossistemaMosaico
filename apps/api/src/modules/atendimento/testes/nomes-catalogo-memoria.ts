import type { Id } from "@mosaico-crm/kernel";
import type { NomesDoCatalogo, RotuloDoCatalogo } from "../casos-de-uso/portas.js";

/** Nomes do catálogo de teste: id → nome; os não cadastrados não existem. */
export class NomesDoCatalogoEmMemoria implements NomesDoCatalogo {
  readonly contas = new Map<Id, string>();
  readonly campanhas = new Map<Id, string>();
  readonly nichos = new Map<Id, string>();
  readonly ofertas = new Map<Id, string>();

  async nomes(pedido: {
    contas: readonly Id[] | null;
    campanhas: readonly Id[] | null;
    nichos: readonly Id[] | null;
    ofertas?: readonly Id[];
  }) {
    const ler = (mapa: Map<Id, string>, ids: readonly Id[] | null): RotuloDoCatalogo[] =>
      (ids ?? [...mapa.keys()]).flatMap((id) => (mapa.has(id) ? [{ id, nome: mapa.get(id)! }] : []));
    return {
      contas: ler(this.contas, pedido.contas),
      campanhas: ler(this.campanhas, pedido.campanhas),
      nichos: ler(this.nichos, pedido.nichos),
      ofertas: ler(this.ofertas, pedido.ofertas ?? []),
    };
  }
}
