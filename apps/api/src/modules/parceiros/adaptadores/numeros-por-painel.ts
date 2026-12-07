import type { FunilPortal, ListaVendasPortal, ResumoPortal } from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";
import type { PainelDoPortal } from "../../painel/index.js";
import type { NumerosDaConta, PedidoNumerosDaConta, PedidoVendasDaConta } from "../casos-de-uso/portas.js";

/**
 * Números do portal pela API pública do `painel` (`PainelDoPortal`): funil e vendas com escopo da
 * conta e a visão `painel.landings_conta`. O formato já é o do contrato (sem dado pessoal).
 */
export class NumerosDaContaPorPainel implements NumerosDaConta {
  constructor(private readonly painel: Pick<PainelDoPortal, "resumo" | "funil" | "listarVendas">) {}

  resumo(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<ResumoPortal>> {
    return this.painel.resumo(contaId, pedido);
  }

  funil(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<FunilPortal>> {
    return this.painel.funil(contaId, pedido);
  }

  /** A lista vai no formato do contrato: data em ISO e o total é a contagem do mesmo período. */
  async listarVendas(contaId: Id, pedido: PedidoVendasDaConta): Promise<Resultado<ListaVendasPortal>> {
    const r = await this.painel.listarVendas(contaId, pedido);
    if (!r.ok) return r;
    const v = r.valor;
    return {
      ok: true,
      valor: {
        periodo: v.periodo,
        quantidade: v.quantidade,
        valorCentavos: v.valorCentavos,
        itens: v.itens.map((i) => ({
          id: i.id,
          origem: i.origem as ListaVendasPortal["itens"][number]["origem"],
          valorCentavos: i.valorCentavos,
          registradaEm: i.registradaEm.toISOString(),
        })),
        total: v.quantidade,
        limite: v.limite,
        deslocamento: v.deslocamento,
      },
    };
  }
}
