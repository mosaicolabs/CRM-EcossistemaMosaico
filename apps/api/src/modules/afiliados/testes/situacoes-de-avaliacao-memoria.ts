import type { Id } from "@mosaico-crm/kernel";
import type { FiltroSituacoes, SituacaoDeAvaliacao, SituacoesDeAvaliacao } from "../../atendimento/index.js";
import type { RepositorioAfiliadosEmMemoria } from "./repositorio-afiliados-memoria.js";

const ESTADOS_APROVADOS: ReadonlySet<string> = new Set(["APROVADO_AGUARDANDO_LIBERACAO", "LIBERADO"]);

/**
 * Porta `SituacoesDeAvaliacao` sobre o repositório em memória do `afiliados`. Mesma regra do
 * adaptador do banco: a decisão vigente é a última gravada da avaliação.
 */
export class SituacoesDeAvaliacaoEmMemoria implements SituacoesDeAvaliacao {
  constructor(private readonly repo: RepositorioAfiliadosEmMemoria) {}

  async situacoesPorLeads(leadIds: readonly Id[]): Promise<Map<Id, SituacaoDeAvaliacao>> {
    const porLead = new Map<Id, SituacaoDeAvaliacao>();
    for (const avaliacao of this.repo.avaliacoes.values()) porLead.set(avaliacao.leadId, avaliacao.estado);
    return new Map(leadIds.map((id): [Id, SituacaoDeAvaliacao] => [id, porLead.get(id) ?? "SEM_AVALIACAO"]));
  }

  async leadsPorFiltro(filtro: FiltroSituacoes): Promise<Id[]> {
    const resultado: Id[] = [];
    for (const avaliacao of this.repo.avaliacoes.values()) {
      if (filtro.situacao !== undefined && avaliacao.estado !== filtro.situacao) continue;
      if (filtro.contaDirecionadaId !== undefined) {
        if (!ESTADOS_APROVADOS.has(avaliacao.estado)) continue;
        const decisoes = this.repo.decisoes.filter((d) => d.avaliacaoId === avaliacao.id);
        const vigente = decisoes[decisoes.length - 1];
        if (!vigente?.contaIds.includes(filtro.contaDirecionadaId)) continue;
      }
      resultado.push(avaliacao.leadId);
    }
    return resultado;
  }
}
