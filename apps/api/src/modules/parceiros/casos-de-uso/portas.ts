import type { FunilPortal, LandingPortal, LeadPortalDetalhe, LeadPortalItem, ListaVendasPortal, ResumoPortal } from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";

/**
 * Portas do portal do parceiro. Cada leitura chega já na forma da API (contratos de
 * `@mosaico-crm/contracts`), e os adaptadores convertem o que cada módulo de origem devolve. Nada
 * aqui importa banco, HTTP nem outro módulo: o que fala com `atendimento`, `painel` e `catalogo`
 * são os adaptadores, pelas APIs públicas deles.
 */

export interface PeriodoPedido {
  /** Datas locais (America/Sao_Paulo), `AAAA-MM-DD`. */
  inicio: string;
  fim: string;
}

/** Números e lista: os filtros do próprio parceiro (a conta vem como argumento, da sessão). */
export interface PedidoNumerosDaConta extends PeriodoPedido {
  campanhaId?: Id | undefined;
  nichoId?: Id | undefined;
}

export interface PedidoLeadsDaConta extends PedidoNumerosDaConta {
  limite: number;
  deslocamento: number;
}

/** Leads ENTREGUES da conta (a lista com dado pessoal, níveis 2 e 3). */
export interface LeadsDaConta {
  listarEntregues(contaId: Id, pedido: PedidoLeadsDaConta): Promise<{ itens: LeadPortalItem[]; total: number }>;
  detalheEntregue(contaId: Id, leadId: Id): Promise<LeadPortalDetalhe | null>;
}

/** Números da conta (todos os leads dela, sem dado pessoal). */
export interface NumerosDaConta {
  resumo(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<ResumoPortal>>;
  funil(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<FunilPortal>>;
  /** Vendas REGISTRADAS do período (todos os níveis): só números e a lista sem dado pessoal. */
  listarVendas(contaId: Id, pedido: PedidoVendasDaConta): Promise<Resultado<ListaVendasPortal>>;
}

export interface PedidoVendasDaConta extends PeriodoPedido {
  limite: number;
  deslocamento: number;
}

/** Referências do catálogo: pertencimento de campanha e nicho à conta, e as landings. */
export interface ReferenciasDaConta {
  campanhaDaConta(contaId: Id, campanhaId: Id): Promise<boolean>;
  nichoDaConta(contaId: Id, nichoId: Id): Promise<boolean>;
  landings(contaId: Id): Promise<LandingPortal[]>;
}
