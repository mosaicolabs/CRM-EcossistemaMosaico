import type { FunilPortal, LandingPortal, LeadPortalDetalhe, ListaLeadsPortal, ListaVendasPortal, ResumoPortal } from "@mosaico-crm/contracts";
import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { PoliticaPortal, type AcaoPortal, type SessaoDoPortal } from "../dominio/politica.js";
import type { LeadsDaConta, NumerosDaConta, PedidoLeadsDaConta, PedidoNumerosDaConta, PedidoVendasDaConta, ReferenciasDaConta } from "./portas.js";

export interface DependenciasConsultasPortal {
  leads: LeadsDaConta;
  numeros: NumerosDaConta;
  referencias: ReferenciasDaConta;
}

/** Filtros que o cliente pode mandar. `contaId` só serve para conferir (outra conta → 404). */
export type FiltrosPortal = PedidoNumerosDaConta & { contaId?: Id | undefined };

const NAO_ENCONTRADO = () => falha("NAO_ENCONTRADO", "Recurso não encontrado.");

/**
 * Leituras do portal do parceiro (plano 006, Tarefa B). Ordem fixa em todas: a política decide a
 * ação, depois a conta vem SEMPRE da sessão, depois o campanha/nicho é conferido contra a conta. Em
 * qualquer falha de pertencimento responde `NAO_ENCONTRADO`, igual a um id inexistente.
 */
export class ConsultasPortal {
  constructor(private readonly deps: DependenciasConsultasPortal) {}

  async resumo(sessao: SessaoDoPortal, pedido: FiltrosPortal): Promise<Resultado<ResumoPortal>> {
    const preparado = await this.preparar(sessao, "ver_numeros", pedido);
    if (!preparado.ok) return preparado;
    return this.deps.numeros.resumo(preparado.valor.contaId, preparado.valor.pedido);
  }

  async funil(sessao: SessaoDoPortal, pedido: FiltrosPortal): Promise<Resultado<FunilPortal>> {
    const preparado = await this.preparar(sessao, "ver_numeros", pedido);
    if (!preparado.ok) return preparado;
    return this.deps.numeros.funil(preparado.valor.contaId, preparado.valor.pedido);
  }

  /** Vendas REGISTRADAS da conta no período: todos os níveis (sem lead, nome ou contato). */
  async listarVendas(sessao: SessaoDoPortal, pedido: PedidoVendasDaConta): Promise<Resultado<ListaVendasPortal>> {
    const permitido = PoliticaPortal.permitir(sessao, "ver_numeros");
    if (!permitido.ok) return permitido;
    return this.deps.numeros.listarVendas(sessao.contaId, pedido);
  }

  async landings(sessao: SessaoDoPortal): Promise<Resultado<LandingPortal[]>> {
    const permitido = PoliticaPortal.permitir(sessao, "ver_numeros");
    if (!permitido.ok) return permitido;
    return ok(await this.deps.referencias.landings(sessao.contaId));
  }

  async listarLeads(
    sessao: SessaoDoPortal,
    pedido: FiltrosPortal & { limite: number; deslocamento: number },
  ): Promise<Resultado<ListaLeadsPortal>> {
    const preparado = await this.preparar(sessao, "ver_leads", pedido);
    if (!preparado.ok) return preparado;
    const { limite, deslocamento } = pedido;
    const lista: PedidoLeadsDaConta = { ...preparado.valor.pedido, limite, deslocamento };
    const { itens, total } = await this.deps.leads.listarEntregues(preparado.valor.contaId, lista);
    return ok({ itens, total, limite, deslocamento });
  }

  async detalheLead(sessao: SessaoDoPortal, leadId: Id): Promise<Resultado<LeadPortalDetalhe>> {
    const permitido = PoliticaPortal.permitir(sessao, "ver_leads");
    if (!permitido.ok) return permitido;
    const lead = await this.deps.leads.detalheEntregue(sessao.contaId, leadId);
    return lead ? ok(lead) : NAO_ENCONTRADO();
  }

  /**
   * Política, conta da sessão e pertencimento de campanha e nicho. Conta de outra no filtro → 404.
   * Devolve o pedido já sem `contaId` (a conta é o argumento separado).
   */
  private async preparar(
    sessao: SessaoDoPortal,
    acao: AcaoPortal,
    pedido: FiltrosPortal,
  ): Promise<Resultado<{ contaId: Id; pedido: PedidoNumerosDaConta }>> {
    const permitido = PoliticaPortal.permitir(sessao, acao);
    if (!permitido.ok) return permitido;
    if (pedido.contaId !== undefined && pedido.contaId !== sessao.contaId) return NAO_ENCONTRADO();
    const { contaId } = PoliticaPortal.filtrar(sessao, pedido);
    if (pedido.campanhaId && !(await this.deps.referencias.campanhaDaConta(contaId, pedido.campanhaId))) {
      return NAO_ENCONTRADO();
    }
    if (pedido.nichoId && !(await this.deps.referencias.nichoDaConta(contaId, pedido.nichoId))) {
      return NAO_ENCONTRADO();
    }
    // Só os campos do pedido de números; o `contaId` do cliente nunca chega aqui.
    const { inicio, fim, campanhaId, nichoId } = pedido;
    return ok({ contaId, pedido: { inicio, fim, campanhaId, nichoId } });
  }
}
