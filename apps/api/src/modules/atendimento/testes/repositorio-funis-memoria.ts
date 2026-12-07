import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import { ConflitoDeUnicidade } from "../casos-de-uso/portas.js";
import type { DadosAfiliadoLido, RepositorioFunis } from "../casos-de-uso/portas-funis.js";
import { ordenarEtapas, type Etapa, type Funil } from "../dominio/funil.js";
import type { Lead } from "../dominio/lead.js";
import type { ContagemPorCategoria } from "../dominio/metricas.js";
import type { Jornada } from "../dominio/tipos.js";

type FunilSemEtapas = Omit<Funil, "etapas">;

/** Linha de afiliado gravada em memória: campos fechados e, em teste, os pessoais da linha. */
export type DadosAfiliadoGravados = DadosAfiliadoLido &
  Partial<{ nome: string; telefone: string; email: string; cidade: string; uf: string; indicacao: string }>;

/**
 * Funis, etapas e leads em memória, com as mesmas regras do banco: unicidade por escopo e por nome
 * de etapa no funil, etapa do lead sempre do funil do lead, sem excluir etapa/funil com leads.
 */
export class RepositorioFunisEmMemoria implements RepositorioFunis {
  private readonly funis = new Map<Id, FunilSemEtapas>();
  private readonly etapas = new Map<Id, Etapa>();
  private readonly leads = new Map<Id, Lead>();
  /** Jornada de cada linha das tabelas de jornada (lead_afiliado, lead_empresa, lead_comprador). */
  readonly linhasDeJornada = new Map<Id, Jornada>();
  /** Campos fechados do afiliado por lead (linha de `lead_afiliado`). Só para os testes. */
  private readonly dadosAfiliado = new Map<Id, DadosAfiliadoGravados>();

  /**
   * Grava a linha de `lead_afiliado` do lead, com os pessoais também (como o banco guarda). A leitura
   * pública tem de devolver só os campos fechados: `buscarDadosAfiliado` devolve a linha inteira.
   */
  gravarDadosAfiliado(leadId: Id, dados: DadosAfiliadoGravados): void {
    this.dadosAfiliado.set(leadId, { ...dados, segmentos: [...dados.segmentos] });
  }

  async buscarDadosAfiliado(leadId: Id): Promise<DadosAfiliadoLido | null> {
    const d = this.dadosAfiliado.get(leadId);
    return d ? { ...d, segmentos: [...d.segmentos] } : null;
  }

  private montar(f: FunilSemEtapas): Funil {
    return {
      ...f,
      etapas: ordenarEtapas([...this.etapas.values()].filter((e) => e.funilId === f.id).map((e) => ({ ...e }))),
    };
  }

  private registrar<K, V>(tx: Transacao, mapa: Map<K, V>, chave: K): void {
    const anterior = mapa.get(chave);
    aoDesfazer(tx, () => {
      if (anterior === undefined) mapa.delete(chave);
      else mapa.set(chave, anterior);
    });
  }

  async buscarFunil(id: Id): Promise<Funil | null> {
    const f = this.funis.get(id);
    return f ? this.montar(f) : null;
  }

  async buscarFunilPadrao(): Promise<Funil | null> {
    const f = [...this.funis.values()].find((x) => x.escopo === "PADRAO");
    return f ? this.montar(f) : null;
  }

  async buscarFunilDaConta(contaId: Id): Promise<Funil | null> {
    const f = [...this.funis.values()].find((x) => x.escopo === "CONTA" && x.contaId === contaId);
    return f ? this.montar(f) : null;
  }

  async buscarFunilDaCampanha(campanhaId: Id): Promise<Funil | null> {
    const f = [...this.funis.values()].find((x) => x.escopo === "CAMPANHA" && x.campanhaId === campanhaId);
    return f ? this.montar(f) : null;
  }

  async listarFunis(o: { limite: number; deslocamento: number }): Promise<{ itens: Funil[]; total: number }> {
    const ordemEscopo = { PADRAO: 0, CONTA: 1, CAMPANHA: 2 } as const;
    const todos = [...this.funis.values()].sort(
      (a, b) =>
        ordemEscopo[a.escopo] - ordemEscopo[b.escopo] ||
        a.criadoEm.getTime() - b.criadoEm.getTime() ||
        a.id.localeCompare(b.id),
    );
    return { itens: todos.slice(o.deslocamento, o.deslocamento + o.limite).map((f) => this.montar(f)), total: todos.length };
  }

  async criarFunil(tx: Transacao, f: Funil): Promise<void> {
    for (const outro of this.funis.values()) {
      if (outro.id === f.id) throw new ConflitoDeUnicidade();
      if (f.escopo === "PADRAO" && outro.escopo === "PADRAO") throw new ConflitoDeUnicidade();
      if (f.escopo === "CONTA" && outro.escopo === "CONTA" && outro.contaId === f.contaId) throw new ConflitoDeUnicidade();
      if (f.escopo === "CAMPANHA" && outro.escopo === "CAMPANHA" && outro.campanhaId === f.campanhaId) {
        throw new ConflitoDeUnicidade();
      }
    }
    const { etapas, ...semEtapas } = f;
    this.registrar(tx, this.funis, f.id);
    this.funis.set(f.id, { ...semEtapas });
    for (const e of etapas) await this.salvarEtapa(tx, e);
  }

  async atualizarFunil(tx: Transacao, f: Funil): Promise<void> {
    const atual = this.funis.get(f.id);
    if (!atual) throw new Error("funil inexistente");
    this.registrar(tx, this.funis, f.id);
    this.funis.set(f.id, { ...atual, nome: f.nome, atualizadoEm: f.atualizadoEm });
  }

  async excluirFunil(tx: Transacao, id: Id): Promise<void> {
    if ([...this.leads.values()].some((l) => l.funilId === id)) throw new Error("funil com leads (chave estrangeira)");
    for (const e of [...this.etapas.values()].filter((x) => x.funilId === id)) {
      this.registrar(tx, this.etapas, e.id);
      this.etapas.delete(e.id);
    }
    this.registrar(tx, this.funis, id);
    this.funis.delete(id);
  }

  async travarFunil(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async buscarEtapa(id: Id): Promise<Etapa | null> {
    const e = this.etapas.get(id);
    return e ? { ...e } : null;
  }

  async salvarEtapa(tx: Transacao, e: Etapa): Promise<void> {
    if (!this.funis.has(e.funilId)) throw new Error("funil inexistente (chave estrangeira)");
    for (const outra of this.etapas.values()) {
      if (outra.id !== e.id && outra.funilId === e.funilId && outra.nome === e.nome) throw new ConflitoDeUnicidade();
    }
    const anterior = this.etapas.get(e.id);
    this.registrar(tx, this.etapas, e.id);
    // O funil da etapa só entra na criação.
    this.etapas.set(e.id, anterior ? { ...e, funilId: anterior.funilId, criadoEm: anterior.criadoEm } : { ...e });
  }

  async excluirEtapa(tx: Transacao, id: Id): Promise<void> {
    if ([...this.leads.values()].some((l) => l.etapaId === id)) throw new Error("etapa com leads (chave estrangeira)");
    this.registrar(tx, this.etapas, id);
    this.etapas.delete(id);
  }

  async travarEtapa(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async contarLeadsNaEtapa(etapaId: Id): Promise<number> {
    return [...this.leads.values()].filter((l) => l.etapaId === etapaId).length;
  }

  async contarLeadsNoFunil(funilId: Id): Promise<number> {
    return [...this.leads.values()].filter((l) => l.funilId === funilId).length;
  }

  async leadsNaEtapa(_tx: Transacao, etapaId: Id): Promise<Id[]> {
    return [...this.leads.values()]
      .filter((l) => l.etapaId === etapaId)
      .map((l) => l.id)
      .sort();
  }

  /** Cópia de todos os leads (para outros dublês do módulo, como o do trabalho no lead). */
  todosOsLeads(): Lead[] {
    return [...this.leads.values()].map((l) => ({ ...l }));
  }

  /** Etapa sem `await` (para outros dublês do módulo). */
  etapaSincrona(id: Id): Etapa | null {
    const e = this.etapas.get(id);
    return e ? { ...e } : null;
  }

  async buscarLead(id: Id): Promise<Lead | null> {
    const l = this.leads.get(id);
    return l ? { ...l } : null;
  }

  async travarLead(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async salvarLead(tx: Transacao, l: Lead): Promise<void> {
    const e = this.etapas.get(l.etapaId);
    if (!e || e.funilId !== l.funilId) throw new Error("etapa fora do funil do lead (chave estrangeira)");
    const anterior = this.leads.get(l.id);
    this.registrar(tx, this.leads, l.id);
    if (anterior) {
      this.leads.set(l.id, {
        ...anterior,
        funilId: l.funilId,
        etapaId: l.etapaId,
        responsavelId: l.responsavelId,
        naReserva: l.naReserva,
        motivoPerda: l.motivoPerda,
        entregueEm: l.entregueEm,
        entreguePorId: l.entreguePorId,
        atualizadoEm: l.atualizadoEm,
      });
      return;
    }
    this.leads.set(l.id, { ...l });
    this.registrar(tx, this.linhasDeJornada, l.id);
    this.linhasDeJornada.set(l.id, l.jornada);
  }

  async contarLeadsPorJornadaECategoria(filtro: { contaId?: Id; jornada?: Jornada }): Promise<ContagemPorCategoria[]> {
    const contagem = new Map<string, ContagemPorCategoria>();
    for (const l of this.leads.values()) {
      if (filtro.contaId && l.contaId !== filtro.contaId) continue;
      if (filtro.jornada && l.jornada !== filtro.jornada) continue;
      const categoriaBase = this.etapas.get(l.etapaId)!.categoriaBase;
      const chave = `${l.jornada}|${categoriaBase}`;
      const atual = contagem.get(chave) ?? { jornada: l.jornada, categoriaBase, total: 0 };
      contagem.set(chave, { ...atual, total: atual.total + 1 });
    }
    return [...contagem.values()];
  }
}
