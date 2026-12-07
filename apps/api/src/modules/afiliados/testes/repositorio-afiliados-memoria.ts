import type { Id, Transacao } from "@mosaico-crm/kernel";
import { ConflitoDeUnicidade, type RepositorioAfiliados } from "../casos-de-uso/portas.js";
import type { AvaliacaoDoLead, MarcacaoDoCriterio, TransicaoDaAvaliacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";
import type { DecisaoDaAvaliacao, EntrevistaDaAvaliacao } from "../dominio/decisao.js";
import type { LiberacaoDaAvaliacao } from "../dominio/liberacao.js";
import type { NotaDaAvaliacao, RegraNota } from "../dominio/nota.js";

/** Repositório em memória para os testes unitários. Mesma regra de unicidade do banco (um por lead). */
export class RepositorioAfiliadosEmMemoria implements RepositorioAfiliados {
  readonly criterios = new Map<Id, Criterio>();
  readonly avaliacoes = new Map<Id, AvaliacaoDoLead>();
  readonly transicoes: TransicaoDaAvaliacao[] = [];
  readonly marcacoes = new Map<string, MarcacaoDoCriterio>();
  readonly regras = new Map<Id, RegraNota>();
  readonly notas = new Map<Id, NotaDaAvaliacao>();
  readonly entrevistas: EntrevistaDaAvaliacao[] = [];
  readonly decisoes: DecisaoDaAvaliacao[] = [];
  /** Uma liberação por avaliação (índice único no banco). */
  readonly liberacoes = new Map<Id, LiberacaoDaAvaliacao>();
  /** Ordem de gravação das notas (o banco usa uma sequência; aqui, um contador). */
  private readonly sequenciaDasNotas = new Map<Id, number>();
  private proximaSequencia = 1;

  private chaveMarcacao(avaliacaoId: Id, criterioId: Id): string {
    return `${avaliacaoId}|${criterioId}`;
  }

  async buscarCriterio(id: Id): Promise<Criterio | null> {
    return this.criterios.get(id) ?? null;
  }

  async listarCriterios(opcoes: { incluirInativos: boolean }): Promise<Criterio[]> {
    return [...this.criterios.values()]
      .filter((c) => opcoes.incluirInativos || c.ativo)
      .sort((a, b) => a.ordem - b.ordem || a.id.localeCompare(b.id));
  }

  async contarCriterios(): Promise<number> {
    return this.criterios.size;
  }

  async salvarCriterio(_tx: Transacao, criterio: Criterio): Promise<void> {
    this.criterios.set(criterio.id, { ...criterio });
  }

  async travarSeed(): Promise<void> {
    return undefined;
  }

  async buscarAvaliacaoPorLead(leadId: Id): Promise<AvaliacaoDoLead | null> {
    return [...this.avaliacoes.values()].find((a) => a.leadId === leadId) ?? null;
  }

  async travarAvaliacaoPorLead(_tx: Transacao, leadId: Id): Promise<AvaliacaoDoLead | null> {
    const a = await this.buscarAvaliacaoPorLead(leadId);
    return a ? { ...a } : null;
  }

  async inserirEntrevista(_tx: Transacao, e: EntrevistaDaAvaliacao): Promise<void> {
    this.entrevistas.push({ ...e });
  }

  async listarEntrevistas(avaliacaoId: Id): Promise<EntrevistaDaAvaliacao[]> {
    return this.entrevistas.filter((e) => e.avaliacaoId === avaliacaoId).map((e) => ({ ...e }));
  }

  async inserirDecisao(_tx: Transacao, d: DecisaoDaAvaliacao): Promise<void> {
    this.decisoes.push({ ...d, contaIds: [...d.contaIds] });
  }

  async listarDecisoes(avaliacaoId: Id): Promise<DecisaoDaAvaliacao[]> {
    return this.decisoes.filter((d) => d.avaliacaoId === avaliacaoId).map((d) => ({ ...d, contaIds: [...d.contaIds] }));
  }

  async buscarLiberacao(avaliacaoId: Id): Promise<LiberacaoDaAvaliacao | null> {
    const l = [...this.liberacoes.values()].find((x) => x.avaliacaoId === avaliacaoId);
    return l ? { ...l } : null;
  }

  async inserirLiberacao(_tx: Transacao, l: LiberacaoDaAvaliacao): Promise<void> {
    const jaExiste = [...this.liberacoes.values()].some((x) => x.avaliacaoId === l.avaliacaoId);
    if (jaExiste) throw new ConflitoDeUnicidade(["avaliacaoId"]);
    this.liberacoes.set(l.id, { ...l });
  }

  async inserirAvaliacao(_tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void> {
    if (await this.buscarAvaliacaoPorLead(avaliacao.leadId)) throw new ConflitoDeUnicidade(["leadId"]);
    this.avaliacoes.set(avaliacao.id, { ...avaliacao });
  }

  async atualizarAvaliacao(_tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void> {
    this.avaliacoes.set(avaliacao.id, { ...avaliacao });
  }

  async registrarTransicao(_tx: Transacao, transicao: TransicaoDaAvaliacao): Promise<void> {
    this.transicoes.push({ ...transicao });
  }

  async listarTransicoes(avaliacaoId: Id): Promise<TransicaoDaAvaliacao[]> {
    return this.transicoes
      .filter((t) => t.avaliacaoId === avaliacaoId)
      .sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime());
  }

  async listarMarcacoes(avaliacaoId: Id): Promise<MarcacaoDoCriterio[]> {
    return [...this.marcacoes.values()].filter((m) => m.avaliacaoId === avaliacaoId);
  }

  async buscarRegraAtiva(): Promise<RegraNota | null> {
    const ativa = [...this.regras.values()].find((r) => r.ativa);
    return ativa ? { ...ativa } : null;
  }

  async listarRegras(): Promise<RegraNota[]> {
    return [...this.regras.values()].sort((a, b) => b.versao - a.versao).map((r) => ({ ...r }));
  }

  async inserirRegra(_tx: Transacao, regra: RegraNota): Promise<void> {
    for (const outra of this.regras.values()) {
      if (outra.versao === regra.versao) throw new ConflitoDeUnicidade(["versao"]);
      if (outra.ativa && regra.ativa) throw new ConflitoDeUnicidade(["ativa"]);
    }
    this.regras.set(regra.id, { ...regra });
  }

  async desativarRegra(_tx: Transacao, id: Id): Promise<void> {
    const regra = this.regras.get(id);
    if (regra) this.regras.set(id, { ...regra, ativa: false });
  }

  async travarRegras(): Promise<void> {
    return undefined;
  }

  async inserirNota(_tx: Transacao, nota: NotaDaAvaliacao): Promise<void> {
    this.notas.set(nota.id, { ...nota, parcelas: nota.parcelas.map((p) => ({ ...p })) });
    this.sequenciaDasNotas.set(nota.id, this.proximaSequencia++);
  }

  async listarNotas(avaliacaoId: Id): Promise<NotaDaAvaliacao[]> {
    const seq = (id: Id) => this.sequenciaDasNotas.get(id) ?? 0;
    return [...this.notas.values()]
      .filter((n) => n.avaliacaoId === avaliacaoId)
      .sort((a, b) => seq(a.id) - seq(b.id))
      .map((n) => ({ ...n, parcelas: n.parcelas.map((p) => ({ ...p })) }));
  }

  async salvarMarcacao(_tx: Transacao, marcacao: MarcacaoDoCriterio): Promise<void> {
    this.marcacoes.set(this.chaveMarcacao(marcacao.avaliacaoId, marcacao.criterioId), { ...marcacao });
  }
}
