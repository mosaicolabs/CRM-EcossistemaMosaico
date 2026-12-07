import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { CategoriaBase } from "../dominio/funil.js";
import type { Fuso } from "../dominio/horario.js";
import type { NomesDoCatalogo, Pagina } from "./portas.js";

/**
 * Leitura PÚBLICA dos leads ENTREGUES a um parceiro (plano 006, Tarefa B). Quem chama passa a conta
 * da sessão do portal; esta leitura nunca aceita conta vinda do cliente. Só entram leads da jornada
 * COMPRADOR_PARCEIRO, da conta, já entregues (`entregueEm` preenchido). Sem "possível mesmo contato".
 */

/** Linha crua do repositório: ids para os nomes do catálogo e os campos do formulário. */
export interface LinhaLeadEntregue {
  id: Id;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  respostas: unknown;
  etapaId: Id;
  etapaNome: string;
  categoria: CategoriaBase;
  funilId: Id;
  entregueEm: Date;
  campanhaId: Id | null;
  nichoId: Id | null;
}

/** Lead entregue como o portal o recebe (nome e contato, só do lead entregue). */
export interface LeadEntregueLido {
  id: Id;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  respostas: unknown;
  etapaId: Id;
  etapaNome: string;
  categoria: CategoriaBase;
  funilId: Id;
  entregueEm: Date;
  campanhaNome: string | null;
  nichoNome: string | null;
}

/** Etapa de um funil como o portal a vê: id, nome e categoria (sem ordem interna). */
export interface EtapaDoFunilLida {
  id: Id;
  nome: string;
  categoria: CategoriaBase;
}

/** Detalhe de um lead entregue: o lead mais as etapas do funil DELE, em ordem (para mover e vender). */
export interface LeadEntregueDetalhe extends LeadEntregueLido {
  etapas: EtapaDoFunilLida[];
}

/** Período em datas locais (America/Sao_Paulo), `AAAA-MM-DD`, fechado nas duas pontas. */
export interface PeriodoLocal {
  inicio: string;
  fim: string;
}

export interface FiltroLeadsEntregues {
  periodo: PeriodoLocal;
  campanhaId?: Id;
  nichoId?: Id;
  limite: number;
  deslocamento: number;
}

/**
 * Repositório da leitura do parceiro. O período chega em instantes [inicio, fimExclusivo): quem
 * converte o dia local é o caso de uso (pelo `Fuso`). A conta é sempre filtro obrigatório.
 */
export interface RepositorioLeadsDoParceiro {
  listarEntregues(
    contaId: Id,
    filtro: { inicio: Date; fimExclusivo: Date; campanhaId?: Id; nichoId?: Id; limite: number; deslocamento: number },
    tx?: Transacao,
  ): Promise<{ itens: LinhaLeadEntregue[]; total: number }>;
  detalheEntregue(contaId: Id, leadId: Id, tx?: Transacao): Promise<LinhaLeadEntregue | null>;
  /** Etapas de um funil, na ordem do funil (`ordem`). Não recebe conta: é do funil, não de um lead. */
  etapasDoFunil(funilId: Id, tx?: Transacao): Promise<EtapaDoFunilLida[]>;
}

export interface DependenciasLeadsDoParceiro {
  repo: RepositorioLeadsDoParceiro;
  nomes: NomesDoCatalogo;
  fuso: Fuso;
}

const DATA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Dia local `AAAA-MM-DD` como {ano, mes, dia}. O formato é validado antes (na rota ou aqui). */
function partesDe(data: string): { ano: number; mes: number; dia: number } {
  const m = DATA_LOCAL.exec(data);
  if (!m) throw new Error("data local inválida");
  return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]) };
}

/** Converte [inicio, fim] (dias locais) em [início do primeiro dia, início do dia seguinte). */
export function intervaloDoPeriodo(periodo: PeriodoLocal, fuso: Fuso): { inicio: Date; fimExclusivo: Date } {
  const i = partesDe(periodo.inicio);
  const f = partesDe(periodo.fim);
  const seguinte = new Date(Date.UTC(f.ano, f.mes - 1, f.dia + 1));
  return {
    inicio: fuso.instanteDe({ ano: i.ano, mes: i.mes, dia: i.dia }, 0),
    fimExclusivo: fuso.instanteDe(
      { ano: seguinte.getUTCFullYear(), mes: seguinte.getUTCMonth() + 1, dia: seguinte.getUTCDate() },
      0,
    ),
  };
}

export class LeadsDoParceiro {
  constructor(private readonly deps: DependenciasLeadsDoParceiro) {}

  /** Lista paginada dos leads entregues da conta no período (pela data de entrega). */
  async listarEntregues(
    contaId: Id,
    pedido: FiltroLeadsEntregues,
    tx?: Transacao,
  ): Promise<Pagina<LeadEntregueLido>> {
    const intervalo = intervaloDoPeriodo(pedido.periodo, this.deps.fuso);
    const { itens, total } = await this.deps.repo.listarEntregues(
      contaId,
      {
        ...intervalo,
        ...(pedido.campanhaId ? { campanhaId: pedido.campanhaId } : {}),
        ...(pedido.nichoId ? { nichoId: pedido.nichoId } : {}),
        limite: pedido.limite,
        deslocamento: pedido.deslocamento,
      },
      tx,
    );
    return { itens: await this.comNomes(itens, tx), total };
  }

  /** Um lead entregue da conta, ou `null` (lead de outra conta, não entregue ou inexistente). */
  async detalheEntregue(contaId: Id, leadId: Id, tx?: Transacao): Promise<LeadEntregueDetalhe | null> {
    const linha = await this.deps.repo.detalheEntregue(contaId, leadId, tx);
    if (!linha) return null;
    const [comNome] = await this.comNomes([linha], tx);
    if (!comNome) return null;
    // As etapas são do funil do próprio lead (a linha já traz o funilId); nada de dado pessoal aqui.
    const etapas = await this.deps.repo.etapasDoFunil(linha.funilId, tx);
    return { ...comNome, etapas };
  }

  /** Nomes de campanha e nicho pelo catálogo (pela interface pública dele, uma consulta por tipo). */
  private async comNomes(linhas: LinhaLeadEntregue[], tx?: Transacao): Promise<LeadEntregueLido[]> {
    const campanhas = [...new Set(linhas.flatMap((l) => (l.campanhaId ? [l.campanhaId] : [])))];
    const nichos = [...new Set(linhas.flatMap((l) => (l.nichoId ? [l.nichoId] : [])))];
    const nomes = await this.deps.nomes.nomes({ contas: [], campanhas, nichos });
    const nomeCampanha = new Map(nomes.campanhas.map((c) => [c.id, c.nome]));
    const nomeNicho = new Map(nomes.nichos.map((n) => [n.id, n.nome]));
    void tx;
    return linhas.map((l) => ({
      id: l.id,
      nome: l.nome,
      telefone: l.telefone,
      email: l.email,
      respostas: l.respostas,
      etapaId: l.etapaId,
      etapaNome: l.etapaNome,
      categoria: l.categoria,
      funilId: l.funilId,
      entregueEm: l.entregueEm,
      campanhaNome: l.campanhaId ? (nomeCampanha.get(l.campanhaId) ?? null) : null,
      nichoNome: l.nichoId ? (nomeNicho.get(l.nichoId) ?? null) : null,
    }));
  }
}
