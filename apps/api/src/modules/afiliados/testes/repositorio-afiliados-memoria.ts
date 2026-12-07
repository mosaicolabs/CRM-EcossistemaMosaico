import type { Id, Transacao } from "@mosaico-crm/kernel";
import { ConflitoDeUnicidade, type RepositorioAfiliados } from "../casos-de-uso/portas.js";
import type { AvaliacaoDoLead, MarcacaoDoCriterio, TransicaoDaAvaliacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";

/** Repositório em memória para os testes unitários. Mesma regra de unicidade do banco (um por lead). */
export class RepositorioAfiliadosEmMemoria implements RepositorioAfiliados {
  readonly criterios = new Map<Id, Criterio>();
  readonly avaliacoes = new Map<Id, AvaliacaoDoLead>();
  readonly transicoes: TransicaoDaAvaliacao[] = [];
  readonly marcacoes = new Map<string, MarcacaoDoCriterio>();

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

  async salvarMarcacao(_tx: Transacao, marcacao: MarcacaoDoCriterio): Promise<void> {
    this.marcacoes.set(this.chaveMarcacao(marcacao.avaliacaoId, marcacao.criterioId), { ...marcacao });
  }
}
