import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import type { Pagina, Paginacao } from "../casos-de-uso/portas.js";
import type {
  AtribuicaoDoLead,
  AtribuicoesDoLead,
  DadosDoLead,
  FiltroContatos,
  FiltroLeads,
  IdsDosLeadsVisiveis,
  LeadResumo,
  LinhaDeContato,
  RepositorioTrabalho,
  TarefaDoDia,
  TarefaResumo,
} from "../casos-de-uso/portas-trabalho.js";
import { estadoPorCategoria, type Lead } from "../dominio/lead.js";
import type { Tarefa } from "../dominio/tarefa.js";
import type { MovimentoLead, NotaLead } from "../dominio/trabalho.js";
import { leadVisivel, type Visibilidade } from "../dominio/visibilidade.js";
import type { RepositorioDistribuicaoEmMemoria } from "./repositorio-distribuicao-memoria.js";
import type { RepositorioEntradasEmMemoria } from "./repositorio-entradas-memoria.js";
import type { RepositorioFunisEmMemoria } from "./repositorio-funis-memoria.js";

/** Trabalho no lead em memória, com as mesmas regras de filtro e visibilidade do adaptador Prisma. */
export class RepositorioTrabalhoEmMemoria implements RepositorioTrabalho {
  readonly movimentos: MovimentoLead[] = [];
  readonly notas: NotaLead[] = [];

  constructor(
    private readonly funis: RepositorioFunisEmMemoria,
    private readonly distribuicao: RepositorioDistribuicaoEmMemoria,
    private readonly entradas: RepositorioEntradasEmMemoria,
  ) {}

  private empilhar<T>(tx: Transacao, lista: T[], item: T): void {
    lista.push(item);
    aoDesfazer(tx, () => {
      const i = lista.lastIndexOf(item);
      if (i >= 0) lista.splice(i, 1);
    });
  }

  async registrarMovimento(tx: Transacao, m: MovimentoLead): Promise<void> {
    this.empilhar(tx, this.movimentos, { ...m });
  }

  async movimentosDoLead(leadId: Id): Promise<MovimentoLead[]> {
    return this.movimentos.filter((m) => m.leadId === leadId).map((m) => ({ ...m }));
  }

  async salvarNota(tx: Transacao, nota: NotaLead): Promise<void> {
    this.empilhar(tx, this.notas, { ...nota });
  }

  async notasDoLead(leadId: Id): Promise<NotaLead[]> {
    return this.notas.filter((n) => n.leadId === leadId).map((n) => ({ ...n }));
  }

  async tarefasDoLead(leadId: Id): Promise<Tarefa[]> {
    return [...this.distribuicao.tarefas.values()]
      .filter((t) => t.leadId === leadId)
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
      .map((t) => ({ ...t }));
  }

  private tarefaAberta(leadId: Id): Tarefa | null {
    return [...this.distribuicao.tarefas.values()].find((t) => t.leadId === leadId && t.estado === "ABERTA") ?? null;
  }

  private morno(leadId: Id): boolean {
    const d = this.entradas.detalhes.get(leadId);
    return d?.jornada === "AFILIADO" && d.interesse !== null;
  }

  private nome(leadId: Id): string | null {
    return this.entradas.detalhes.get(leadId)?.nome ?? null;
  }

  private tarefaResumo(t: Tarefa, instante: Date): TarefaResumo {
    return {
      id: t.id,
      tipo: t.tipo,
      descricao: t.descricao,
      vencimento: t.vencimento,
      prazoEstourado: t.vencimento.getTime() <= instante.getTime(),
    };
  }

  private resumo(l: Lead, instante: Date): LeadResumo {
    const etapa = this.funis.etapaSincrona(l.etapaId);
    if (!etapa) throw new Error("lead sem etapa");
    const t = this.tarefaAberta(l.id);
    return {
      id: l.id,
      jornada: l.jornada,
      contaId: l.contaId,
      ofertaId: l.ofertaId,
      campanhaId: l.campanhaId,
      nichoId: l.nichoId,
      funilId: l.funilId,
      etapaId: l.etapaId,
      categoriaBase: etapa.categoriaBase,
      estado: estadoPorCategoria(etapa.categoriaBase),
      responsavelId: l.responsavelId,
      filaId: l.filaId,
      naReserva: l.naReserva,
      nome: this.nome(l.id),
      morno: this.morno(l.id),
      criadoEm: l.criadoEm,
      tarefa: t ? this.tarefaResumo(t, instante) : null,
    };
  }

  private passa(l: Lead, f: FiltroLeads, instante: Date): boolean {
    if (f.jornada && l.jornada !== f.jornada) return false;
    if (f.contaId && l.contaId !== f.contaId) return false;
    if (f.campanhaId && l.campanhaId !== f.campanhaId) return false;
    if (f.nichoId && l.nichoId !== f.nichoId) return false;
    if (f.etapaId && l.etapaId !== f.etapaId) return false;
    if (f.responsavelId && l.responsavelId !== f.responsavelId) return false;
    if (f.naReserva !== undefined && l.naReserva !== f.naReserva) return false;
    if (f.prazoEstourado !== undefined) {
      const t = this.tarefaAberta(l.id);
      const vencida = t !== null && t.vencimento.getTime() <= instante.getTime();
      if (vencida !== f.prazoEstourado) return false;
    }
    if (f.morno !== undefined && this.morno(l.id) !== f.morno) return false;
    return true;
  }

  async idsDosLeadsVisiveis(visibilidade: Visibilidade): Promise<IdsDosLeadsVisiveis> {
    const leads = this.funis.todosOsLeads().filter((l) => leadVisivel(visibilidade, l));
    const unicos = (ids: (Id | null)[]) => [...new Set(ids.filter((i): i is Id => i !== null))];
    return {
      contaIds: unicos(leads.map((l) => l.contaId)),
      campanhaIds: unicos(leads.map((l) => l.campanhaId)),
      nichoIds: unicos(leads.map((l) => l.nichoId)),
      funilIds: unicos(leads.map((l) => l.funilId)),
    };
  }

  async listarLeads(
    filtro: FiltroLeads,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
  ): Promise<Pagina<LeadResumo>> {
    const todos = this.funis
      .todosOsLeads()
      .filter((l) => leadVisivel(visibilidade, l) && this.passa(l, filtro, instante))
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime() || b.id.localeCompare(a.id));
    return {
      itens: todos.slice(paginacao.deslocamento, paginacao.deslocamento + paginacao.limite).map((l) => this.resumo(l, instante)),
      total: todos.length,
    };
  }

  /** Mesma regra do adaptador Prisma: nome (afiliado, empresa ou comprador) ou contato (e-mail, telefone). */
  private casaBusca(leadId: Id, termo: string, digitos: string): boolean {
    const nome = this.entradas.detalhes.get(leadId)?.nome ?? "";
    if (nome.toLocaleLowerCase("pt-BR").includes(termo)) return true;
    const c = this.entradas.contatos.find((x) => x.leadId === leadId);
    if (c?.email && c.email.includes(termo)) return true;
    return digitos.length >= 4 && !!c?.telefone && c.telefone.includes(digitos);
  }

  async buscarContatos(filtro: FiltroContatos, visibilidade: Visibilidade, paginacao: Paginacao): Promise<Pagina<LinhaDeContato>> {
    const termo = filtro.busca?.toLocaleLowerCase("pt-BR");
    const digitos = filtro.busca?.replace(/\D/g, "") ?? "";
    const todos = this.funis
      .todosOsLeads()
      .filter((l) => l.jornada === filtro.jornada && leadVisivel(visibilidade, l))
      .filter((l) => !filtro.leadIds || filtro.leadIds.includes(l.id))
      .filter((l) => !filtro.excluirLeadIds || !filtro.excluirLeadIds.includes(l.id))
      .filter((l) => !filtro.contaId || l.contaId === filtro.contaId)
      .filter((l) => !filtro.responsavelId || l.responsavelId === filtro.responsavelId)
      .filter((l) => !filtro.etapaCategoria || this.funis.etapaSincrona(l.etapaId)?.categoriaBase === filtro.etapaCategoria)
      .filter((l) => {
        if (!filtro.frente) return true;
        const d = this.entradas.detalhes.get(l.id);
        if (d?.jornada !== "AFILIADO") return false;
        return d.frente === filtro.frente || (filtro.incluirQueroIndicar === true && d.interesse?.produto === filtro.frente);
      })
      .filter((l) => !termo || this.casaBusca(l.id, termo, digitos))
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime() || b.id.localeCompare(a.id));
    const linhas = todos.slice(paginacao.deslocamento, paginacao.deslocamento + paginacao.limite).map((l): LinhaDeContato => {
      const etapa = this.funis.etapaSincrona(l.etapaId);
      if (!etapa) throw new Error("lead sem etapa");
      const d = this.entradas.detalhes.get(l.id);
      const movimentos = this.movimentos.filter((m) => m.leadId === l.id).map((m) => m.ocorridoEm.getTime());
      const notas = this.notas.filter((n) => n.leadId === l.id).map((n) => n.criadoEm.getTime());
      return {
        leadId: l.id,
        contaId: l.contaId,
        ofertaId: l.ofertaId,
        etapaNome: etapa.nome,
        categoriaBase: etapa.categoriaBase,
        responsavelId: l.responsavelId,
        nome: d?.nome ?? null,
        cidade: d?.jornada === "AFILIADO" ? d.cidade : null,
        uf: d?.jornada === "AFILIADO" ? d.uf : null,
        empresa: d?.jornada === "EMPRESA" ? d.empresa : null,
        ultimaAtividadeEm: new Date(Math.max(l.criadoEm.getTime(), ...movimentos, ...notas)),
      };
    });
    return { itens: linhas, total: todos.length };
  }

  async resumoDoLead(leadId: Id, instante: Date): Promise<LeadResumo | null> {
    const l = this.funis.todosOsLeads().find((x) => x.id === leadId);
    return l ? this.resumo(l, instante) : null;
  }

  async dadosDoLead(leadId: Id): Promise<DadosDoLead> {
    const c = this.entradas.contatos.find((x) => x.leadId === leadId);
    return {
      contato: c ? { telefone: c.telefone, email: c.email } : null,
      detalhes: this.entradas.detalhes.get(leadId) ?? null,
    };
  }

  async tarefasAbertasDoResponsavel(
    usuarioId: Id,
    ate: Date,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
  ): Promise<Pagina<TarefaDoDia>> {
    const leads = new Map(
      this.funis
        .todosOsLeads()
        .filter((l) => l.responsavelId === usuarioId && leadVisivel(visibilidade, l))
        .map((l) => [l.id, l]),
    );
    const todas = [...this.distribuicao.tarefas.values()]
      .filter((t) => t.estado === "ABERTA" && t.vencimento.getTime() < ate.getTime() && leads.has(t.leadId))
      .sort((a, b) => a.vencimento.getTime() - b.vencimento.getTime() || a.id.localeCompare(b.id));
    return {
      itens: todas.slice(paginacao.deslocamento, paginacao.deslocamento + paginacao.limite).map((t) => {
        const l = leads.get(t.leadId) as Lead;
        return {
          tarefa: this.tarefaResumo(t, instante),
          lead: { id: l.id, jornada: l.jornada, contaId: l.contaId, etapaId: l.etapaId, nome: this.nome(l.id) },
        };
      }),
      total: todas.length,
    };
  }
}

/** Atribuições em memória, por lead. */
export class AtribuicoesEmMemoria implements AtribuicoesDoLead {
  readonly porLead = new Map<Id, AtribuicaoDoLead[]>();

  async doLead(leadId: Id): Promise<AtribuicaoDoLead[]> {
    return [...(this.porLead.get(leadId) ?? [])];
  }

  async doLeads(leadIds: readonly Id[]): Promise<Map<Id, AtribuicaoDoLead[]>> {
    const saida = new Map<Id, AtribuicaoDoLead[]>();
    for (const id of new Set(leadIds)) saida.set(id, [...(this.porLead.get(id) ?? [])]);
    return saida;
  }
}
