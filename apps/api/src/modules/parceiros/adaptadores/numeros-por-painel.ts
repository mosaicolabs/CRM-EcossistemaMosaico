import type { FunilPortal, ResumoPortal } from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";
import type { PainelDoPortal } from "../../painel/index.js";
import type { NumerosDaConta, PedidoNumerosDaConta } from "../casos-de-uso/portas.js";

/**
 * Números do portal pela API pública do `painel` (`PainelDoPortal`): funil com escopo da conta e
 * a visão `painel.landings_conta`. O formato já é o do contrato (sem dado pessoal).
 */
export class NumerosDaContaPorPainel implements NumerosDaConta {
  constructor(private readonly painel: Pick<PainelDoPortal, "resumo" | "funil">) {}

  resumo(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<ResumoPortal>> {
    return this.painel.resumo(contaId, pedido);
  }

  funil(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<FunilPortal>> {
    return this.painel.funil(contaId, pedido);
  }
}
