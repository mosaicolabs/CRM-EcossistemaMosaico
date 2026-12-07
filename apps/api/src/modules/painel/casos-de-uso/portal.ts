import { ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import { comConversao, contagensZeradas, type ContagensFunil } from "../dominio/numeros.js";
import { resolverPeriodos, type Periodo, type PeriodosDoPainel } from "../dominio/periodo.js";
import type { LeitorPainel, LinhaFunilLida } from "./portas.js";

/**
 * Painel do portal do parceiro (plano 006, Tarefa B). Os números são de TODOS os leads da conta
 * (D8): inclusive os que a Mosaico ainda qualifica. Só a lista de leads entregues traz dado pessoal,
 * e essa lista não passa por aqui. A conta vem da sessão do portal, nunca do cliente.
 */

/** Landing da conta, como a visão `painel.landings_conta` a devolve. Sem acessos (Fase 5). */
export interface LandingLida {
  id: Id;
  nome: string;
  subdominio: string | null;
}

/** Leitura das landings da conta: só a visão `painel.landings_conta` (R6). */
export interface LeitorLandingsPortal {
  landings(contaId: Id): Promise<LandingLida[]>;
}

/** Venda REGISTRADA da conta, como a visão `painel.vendas_conta` a devolve. Sem dado pessoal. */
export interface VendaLidaPortal {
  id: Id;
  origem: string;
  valorCentavos: number;
  registradaEm: Date;
}

/**
 * Leitura das vendas REGISTRADAS da conta: só a visão `painel.vendas_conta` (plano 006, Tarefa C).
 * O período chega em datas locais e a conversão para o fuso fica no adaptador.
 */
export interface LeitorVendasPortal {
  totais(contaId: Id, periodo: Periodo): Promise<{ quantidade: number; valorCentavos: number }>;
  listar(contaId: Id, periodo: Periodo, pagina: { limite: number; deslocamento: number }): Promise<VendaLidaPortal[]>;
}

export interface DependenciasPainelPortal {
  leitor: LeitorPainel;
  landings: LeitorLandingsPortal;
  vendas: LeitorVendasPortal;
  relogio: Relogio;
}

export interface PedidoPainelPortal {
  inicio: string;
  fim: string;
  campanhaId?: Id | undefined;
  nichoId?: Id | undefined;
}

/** Uma linha do funil do portal. `chave` é a campanha (no agrupamento) ou `null` (no resumo). */
export interface LinhaFunilPortalLida {
  chave: { id: Id; nome: string } | null;
  atual: ReturnType<typeof comConversao>;
  anterior: ReturnType<typeof comConversao>;
}

export interface ResumoPortalLido {
  periodo: Periodo;
  anterior: Periodo;
  funil: LinhaFunilPortalLida[];
  vendas: { quantidade: number; valorCentavos: number };
  landings: Array<{ id: Id; nome: string; subdominio: string | null; acessos: null }>;
}

export interface PedidoVendasPainel {
  inicio: string;
  fim: string;
  limite: number;
  deslocamento: number;
}

export interface VendasPortalLido {
  periodo: Periodo;
  quantidade: number;
  valorCentavos: number;
  itens: VendaLidaPortal[];
  limite: number;
  deslocamento: number;
}

export interface FunilPortalLido {
  periodo: Periodo;
  anterior: Periodo;
  agrupamento: "campanha";
  linhas: LinhaFunilPortalLida[];
}

const JORNADA_DO_PORTAL = "COMPRADOR_PARCEIRO";

function somar(linhas: LinhaFunilLida[], lado: "atual" | "anterior"): ContagensFunil {
  return linhas.reduce<ContagensFunil>(
    (acc, l) => ({
      entradas: acc.entradas + l[lado].entradas,
      novos: acc.novos + l[lado].novos,
      emAndamento: acc.emAndamento + l[lado].emAndamento,
      ganhos: acc.ganhos + l[lado].ganhos,
      perdidos: acc.perdidos + l[lado].perdidos,
    }),
    contagensZeradas(),
  );
}

export class PainelDoPortal {
  constructor(private readonly deps: DependenciasPainelPortal) {}

  /** Números do período (uma linha agregada da conta) e as landings da conta. */
  async resumo(contaId: Id, pedido: PedidoPainelPortal): Promise<Resultado<ResumoPortalLido>> {
    const periodos = this.periodos(pedido);
    if (!periodos.ok) return periodos;
    const linhas = await this.lerFunil(contaId, pedido, "jornada", periodos.valor);
    const landings = await this.deps.landings.landings(contaId);
    const vendas = await this.deps.vendas.totais(contaId, periodos.valor.atual);
    return ok({
      periodo: periodos.valor.atual,
      anterior: periodos.valor.anterior,
      funil: [{ chave: null, atual: comConversao(somar(linhas, "atual")), anterior: comConversao(somar(linhas, "anterior")) }],
      vendas,
      landings: landings.map((l) => ({ id: l.id, nome: l.nome, subdominio: l.subdominio, acessos: null })),
    });
  }

  /**
   * Vendas REGISTRADAS da conta no período, com a página pedida. O total de vendas é o da contagem
   * do período (o mesmo número do resumo); a lista não traz lead, nome nem contato.
   */
  async listarVendas(contaId: Id, pedido: PedidoVendasPainel): Promise<Resultado<VendasPortalLido>> {
    const periodos = this.periodos(pedido);
    if (!periodos.ok) return periodos;
    const periodo = periodos.valor.atual;
    const totais = await this.deps.vendas.totais(contaId, periodo);
    const itens = await this.deps.vendas.listar(contaId, periodo, { limite: pedido.limite, deslocamento: pedido.deslocamento });
    return ok({
      periodo,
      quantidade: totais.quantidade,
      valorCentavos: totais.valorCentavos,
      itens,
      limite: pedido.limite,
      deslocamento: pedido.deslocamento,
    });
  }

  /** Funil do período por campanha da conta (ou só a campanha pedida). */
  async funil(contaId: Id, pedido: PedidoPainelPortal): Promise<Resultado<FunilPortalLido>> {
    const periodos = this.periodos(pedido);
    if (!periodos.ok) return periodos;
    const linhas = await this.lerFunil(contaId, pedido, "campanha", periodos.valor);
    return ok({
      periodo: periodos.valor.atual,
      anterior: periodos.valor.anterior,
      agrupamento: "campanha",
      linhas: linhas.map((l) => ({
        chave: l.chaveId !== null && l.chaveNome !== null ? { id: l.chaveId as Id, nome: l.chaveNome } : null,
        atual: comConversao(l.atual),
        anterior: comConversao(l.anterior),
      })),
    });
  }

  private periodos(pedido: PedidoPainelPortal): Resultado<PeriodosDoPainel> {
    return resolverPeriodos(pedido.inicio, pedido.fim);
  }

  /** Só leads COMPRADOR_PARCEIRO da conta; o escopo CONTAS e os filtros entram na consulta. */
  private async lerFunil(
    contaId: Id,
    pedido: PedidoPainelPortal,
    agrupamento: "jornada" | "campanha",
    periodos: PeriodosDoPainel,
  ): Promise<LinhaFunilLida[]> {
    const lidas = await this.deps.leitor.funil({
      escopo: { tipo: "CONTAS", contaIds: [contaId] },
      filtros: {
        ...(pedido.campanhaId ? { campanhaId: pedido.campanhaId } : {}),
        ...(pedido.nichoId ? { nichoId: pedido.nichoId } : {}),
      },
      periodos,
      agrupamento,
    });
    return lidas.filter((l) => l.jornada === JORNADA_DO_PORTAL);
  }
}
