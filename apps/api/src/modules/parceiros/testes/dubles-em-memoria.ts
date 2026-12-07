import type { FunilPortal, LandingPortal, LeadPortalDetalhe, LeadPortalItem, ResumoPortal, ListaVendasPortal } from "@mosaico-crm/contracts";
import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import type { LeadsDaConta, NumerosDaConta, PedidoLeadsDaConta, PedidoNumerosDaConta, PedidoVendasDaConta, ReferenciasDaConta } from "../casos-de-uso/portas.js";

// Dublês das portas do parceiro (testes do módulo, fora da API pública de produção).

/** Lead entregue de teste: a conta fica aqui (a entrega real é da Tarefa C). */
export interface LeadDeTesteParceiro {
  id: Id;
  contaId: Id;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  respostas: unknown;
  etapa: { id: Id; nome: string; categoria: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO" };
  /** Etapas do funil do lead, em ordem. Sem informar, o dublê devolve só a etapa atual. */
  etapasDoFunil?: { id: Id; nome: string; categoria: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO" }[];
  campanha: string | null;
  nicho: string | null;
  entregueEm: Date;
}

export class LeadsDaContaEmMemoria implements LeadsDaConta {
  readonly leads: LeadDeTesteParceiro[] = [];

  adicionar(lead: LeadDeTesteParceiro): void {
    this.leads.push(lead);
  }

  private doParceiro(contaId: Id): LeadDeTesteParceiro[] {
    return this.leads
      .filter((l) => l.contaId === contaId)
      .sort((a, b) => b.entregueEm.getTime() - a.entregueEm.getTime() || (a.id < b.id ? 1 : -1));
  }

  async listarEntregues(contaId: Id, pedido: PedidoLeadsDaConta): Promise<{ itens: LeadPortalItem[]; total: number }> {
    const todos = this.doParceiro(contaId);
    return {
      itens: todos.slice(pedido.deslocamento, pedido.deslocamento + pedido.limite).map(itemDe),
      total: todos.length,
    };
  }

  async detalheEntregue(contaId: Id, leadId: Id): Promise<LeadPortalDetalhe | null> {
    const lead = this.doParceiro(contaId).find((l) => l.id === leadId);
    if (!lead) return null;
    const etapas = (lead.etapasDoFunil ?? [lead.etapa]).map((e) => ({ id: e.id, nome: e.nome, categoria: e.categoria }));
    return { ...itemDe(lead), respostas: lead.respostas, etapas };
  }
}

const itemDe = (l: LeadDeTesteParceiro): LeadPortalItem => ({
  id: l.id,
  nome: l.nome,
  telefone: l.telefone,
  email: l.email,
  etapa: { id: l.etapa.id, nome: l.etapa.nome, categoria: l.etapa.categoria },
  campanha: l.campanha,
  nicho: l.nicho,
  entregueEm: l.entregueEm.toISOString(),
});

const zero = { entradas: 0, novos: 0, emAndamento: 0, ganhos: 0, perdidos: 0, conversao: null };

export class NumerosDaContaEmMemoria implements NumerosDaConta {
  private readonly porConta = new Map<Id, { entradas: number; ganhos: number }>();

  /** Números de teste da conta (um agregado; o cálculo real fica com o `painel`). */
  preparar(contaId: Id, numeros: { entradas?: number; ganhos?: number }): void {
    this.porConta.set(contaId, { entradas: numeros.entradas ?? 0, ganhos: numeros.ganhos ?? 0 });
  }

  private numerosDa(contaId: Id) {
    const p = this.porConta.get(contaId) ?? { entradas: 0, ganhos: 0 };
    return { ...zero, entradas: p.entradas, ganhos: p.ganhos, conversao: p.entradas === 0 ? null : p.ganhos / p.entradas };
  }

  async resumo(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<ResumoPortal>> {
    const n = this.numerosDa(contaId);
    return ok({
      periodo: { inicio: pedido.inicio, fim: pedido.fim },
      anterior: { inicio: pedido.inicio, fim: pedido.fim },
      funil: [{ chave: null, atual: n, anterior: zero }],
      vendas: { quantidade: 0, valorCentavos: 0 },
      landings: [],
    });
  }

  /** Sem vendas nos números de teste: a lista do período sai vazia. */
  async listarVendas(_contaId: Id, pedido: PedidoVendasDaConta): Promise<Resultado<ListaVendasPortal>> {
    return ok({
      periodo: { inicio: pedido.inicio, fim: pedido.fim },
      quantidade: 0,
      valorCentavos: 0,
      itens: [],
      total: 0,
      limite: pedido.limite,
      deslocamento: pedido.deslocamento,
    });
  }

  async funil(contaId: Id, pedido: PedidoNumerosDaConta): Promise<Resultado<FunilPortal>> {
    void contaId;
    return ok({
      periodo: { inicio: pedido.inicio, fim: pedido.fim },
      anterior: { inicio: pedido.inicio, fim: pedido.fim },
      agrupamento: "campanha",
      linhas: [],
    });
  }
}

export class ReferenciasDaContaEmMemoria implements ReferenciasDaConta {
  private readonly campanhas = new Map<Id, Id>();
  private readonly nichos = new Map<Id, Id>();
  private readonly landingsPorConta = new Map<Id, LandingPortal[]>();

  /** Campanha de teste da conta. */
  campanha(contaId: Id, campanhaId: Id): void {
    this.campanhas.set(campanhaId, contaId);
  }

  /** Nicho de teste da campanha (que, por sua vez, é da conta). */
  nicho(contaId: Id, nichoId: Id, campanhaId: Id): void {
    this.campanha(contaId, campanhaId);
    this.nichos.set(nichoId, campanhaId);
  }

  landing(contaId: Id, landing: LandingPortal): void {
    this.landingsPorConta.set(contaId, [...(this.landingsPorConta.get(contaId) ?? []), landing]);
  }

  async campanhaDaConta(contaId: Id, campanhaId: Id): Promise<boolean> {
    return this.campanhas.get(campanhaId) === contaId;
  }

  async nichoDaConta(contaId: Id, nichoId: Id): Promise<boolean> {
    const campanhaId = this.nichos.get(nichoId);
    return campanhaId !== undefined && this.campanhas.get(campanhaId) === contaId;
  }

  async landings(contaId: Id): Promise<LandingPortal[]> {
    return [...(this.landingsPorConta.get(contaId) ?? [])];
  }
}
