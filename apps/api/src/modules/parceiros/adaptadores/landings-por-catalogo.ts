import type { LandingPortal } from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import type { RepositorioCatalogo } from "../../catalogo/index.js";
import type { ReferenciasDaConta } from "../casos-de-uso/portas.js";

const POR_PAGINA = 50;
/** Teto de proteção: uma conta tem poucas landings; o limite evita varrer o catálogo inteiro. */
const MAX_PAGINAS = 10;

/**
 * Pertencimento de campanha e nicho à conta, e as landings da conta, pelo repositório exportado no
 * index do `catalogo` (nunca pelas tabelas dele). Campanha/nicho de outra conta: `false`.
 */
export class ReferenciasDaContaPorCatalogo implements ReferenciasDaConta {
  constructor(private readonly catalogo: Pick<RepositorioCatalogo, "buscarCampanha" | "buscarNicho" | "listarLandings">) {}

  async campanhaDaConta(contaId: Id, campanhaId: Id): Promise<boolean> {
    const campanha = await this.catalogo.buscarCampanha(campanhaId);
    return campanha !== null && campanha.contaId === contaId;
  }

  async nichoDaConta(contaId: Id, nichoId: Id): Promise<boolean> {
    const nicho = await this.catalogo.buscarNicho(nichoId);
    if (!nicho) return false;
    return this.campanhaDaConta(contaId, nicho.campanhaId);
  }

  async landings(contaId: Id): Promise<LandingPortal[]> {
    const saida: LandingPortal[] = [];
    for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
      const r = await this.catalogo.listarLandings({ contaId, limite: POR_PAGINA, deslocamento: pagina * POR_PAGINA });
      saida.push(...r.itens.map((l) => ({ id: l.id, nome: l.nome, subdominio: l.subdominio, acessos: null })));
      if ((pagina + 1) * POR_PAGINA >= r.total) break;
    }
    return saida;
  }
}
