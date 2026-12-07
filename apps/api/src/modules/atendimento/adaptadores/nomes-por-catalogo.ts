import type { Id } from "@mosaico-crm/kernel";
import type { RepositorioCatalogo } from "../../catalogo/index.js";
import type { NomesDoCatalogo, RotuloDoCatalogo } from "../casos-de-uso/portas.js";

const POR_PAGINA = 200;
/** Teto de proteção: no máximo 2000 itens por tipo (o catálogo real fica muito abaixo). */
const MAX_PAGINAS = 10;

type Pagina<T> = { itens: T[]; total: number };

async function todos<T extends { id: Id; nome: string }>(listar: (p: { limite: number; deslocamento: number }) => Promise<Pagina<T>>): Promise<RotuloDoCatalogo[]> {
  const saida: RotuloDoCatalogo[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const r = await listar({ limite: POR_PAGINA, deslocamento: pagina * POR_PAGINA });
    saida.push(...r.itens.map((i) => ({ id: i.id, nome: i.nome })));
    if ((pagina + 1) * POR_PAGINA >= r.total) break;
  }
  return saida;
}

async function pelosIds<T extends { id: Id; nome: string }>(ids: readonly Id[], buscar: (id: Id) => Promise<T | null>): Promise<RotuloDoCatalogo[]> {
  const saida: RotuloDoCatalogo[] = [];
  for (const id of ids.slice(0, MAX_PAGINAS * POR_PAGINA)) {
    const item = await buscar(id);
    if (item) saida.push({ id: item.id, nome: item.nome });
  }
  return saida;
}

/** Nomes do catálogo lidos pelo repositório exportado no index do `catalogo` (sem ler as tabelas dele). */
export class NomesPorCatalogo implements NomesDoCatalogo {
  constructor(
    private readonly catalogo: Pick<
      RepositorioCatalogo,
      "listarContas" | "listarCampanhas" | "listarNichos" | "buscarConta" | "buscarCampanha" | "buscarNicho" | "buscarOferta"
    >,
  ) {}

  async nomes(pedido: {
    contas: readonly Id[] | null;
    campanhas: readonly Id[] | null;
    nichos: readonly Id[] | null;
    ofertas?: readonly Id[];
  }) {
    const c = this.catalogo;
    const contas = pedido.contas === null ? await todos((p) => c.listarContas(p)) : await pelosIds(pedido.contas, (id) => c.buscarConta(id));
    const campanhas =
      pedido.campanhas === null ? await todos((p) => c.listarCampanhas(p)) : await pelosIds(pedido.campanhas, (id) => c.buscarCampanha(id));
    const nichos = pedido.nichos === null ? await todos((p) => c.listarNichos(p)) : await pelosIds(pedido.nichos, (id) => c.buscarNicho(id));
    const ofertas = await pelosIds(pedido.ofertas ?? [], (id) => c.buscarOferta(id));
    return { contas, campanhas, nichos, ofertas };
  }
}
