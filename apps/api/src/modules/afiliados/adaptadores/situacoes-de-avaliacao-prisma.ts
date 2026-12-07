import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { FiltroSituacoes, SituacaoDeAvaliacao, SituacoesDeAvaliacao } from "../../atendimento/index.js";

/**
 * Estados em que a aprovação está de pé: o direcionamento da última decisão vale para a conta.
 * Reabrir tira o lead destes estados (a decisão vigente volta a ser a da nova avaliação).
 */
const ESTADOS_APROVADOS = ["APROVADO_AGUARDANDO_LIBERACAO", "LIBERADO"] as const;
const ESTADOS_APROVADOS_SET: ReadonlySet<string> = new Set(ESTADOS_APROVADOS);

/**
 * Porta `SituacoesDeAvaliacao` do `atendimento` com o banco do módulo `afiliados` (plano 005,
 * Tarefa F). Lê só as tabelas da avaliação. Lead sem linha de avaliação sai como `SEM_AVALIACAO`.
 */
export class SituacoesDeAvaliacaoPrisma implements SituacoesDeAvaliacao {
  constructor(private readonly prisma: PrismaClient) {}

  async situacoesPorLeads(leadIds: readonly Id[]): Promise<Map<Id, SituacaoDeAvaliacao>> {
    const mapa = new Map<Id, SituacaoDeAvaliacao>(leadIds.map((id) => [id, "SEM_AVALIACAO"]));
    if (leadIds.length === 0) return mapa;
    const linhas = await this.prisma.avaliacao.findMany({
      where: { leadId: { in: [...leadIds] } },
      select: { leadId: true, estado: true },
    });
    for (const linha of linhas) mapa.set(linha.leadId as Id, linha.estado);
    return mapa;
  }

  async leadsPorFiltro(filtro: FiltroSituacoes): Promise<Id[]> {
    if (filtro.contaDirecionadaId === undefined) {
      const linhas = await this.prisma.avaliacao.findMany({
        where: filtro.situacao !== undefined ? { estado: filtro.situacao } : {},
        select: { leadId: true },
      });
      return linhas.map((l) => l.leadId as Id);
    }
    // Aprovados para a conta: o estado é de aprovação e a última decisão (a vigente) direcionou a conta.
    if (filtro.situacao !== undefined && !ESTADOS_APROVADOS_SET.has(filtro.situacao)) return [];
    const estados = filtro.situacao !== undefined ? [filtro.situacao] : [...ESTADOS_APROVADOS];
    const linhas = await this.prisma.avaliacao.findMany({
      where: { estado: { in: estados } },
      select: {
        leadId: true,
        decisoes: {
          orderBy: { sequencia: "desc" },
          take: 1,
          select: { direcionamentos: { select: { contaId: true } } },
        },
      },
    });
    return linhas
      .filter((l) => (l.decisoes[0]?.direcionamentos ?? []).some((d) => d.contaId === filtro.contaDirecionadaId))
      .map((l) => l.leadId as Id);
  }
}
