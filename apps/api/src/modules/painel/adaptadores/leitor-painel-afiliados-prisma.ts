import type { PrismaClient } from "@mosaico-crm/database";
import type { LeitorPainelAfiliados, ResumoAfiliadosLido } from "../casos-de-uso/afiliados.js";
import type { PeriodosDoPainel } from "../dominio/periodo.js";
import { limites } from "./leitor-painel-prisma.js";

/**
 * Leitor do painel de afiliados em SQL. Lê SÓ a visão `painel.afiliados` (R6), que já traz só
 * leads AFILIADO e sem dado pessoal. O período entra como parâmetro (fim exclusivo, fuso de São Paulo).
 */
export class LeitorPainelAfiliadosPrisma implements LeitorPainelAfiliados {
  constructor(private readonly prisma: PrismaClient) {}

  async resumo(c: { periodos: PeriodosDoPainel }): Promise<ResumoAfiliadosLido> {
    const [linha] = await this.prisma.$queryRaw<LinhaSql[]>`
      WITH lim AS (${limites(c.periodos)})
      SELECT
        COUNT(*) AS cadastros,
        COUNT(*) FILTER (WHERE v.estado_avaliacao IN ('EM_AVALIACAO', 'COMPLEMENTO_PEDIDO')) AS em_avaliacao,
        COUNT(*) FILTER (WHERE v.estado_avaliacao IS NULL) AS sem_avaliacao,
        COUNT(*) FILTER (WHERE v.estado_avaliacao = 'APROVADO_AGUARDANDO_LIBERACAO') AS aprovados,
        COUNT(*) FILTER (WHERE v.estado_avaliacao = 'RECUSADO') AS recusados,
        COUNT(*) FILTER (WHERE v.estado_avaliacao = 'LIBERADO') AS liberados,
        AVG(EXTRACT(EPOCH FROM (v.primeira_decisao_em - v.recebido_em)) / 3600.0)
          FILTER (WHERE v.primeira_decisao_em IS NOT NULL) AS tempo_medio_horas,
        COUNT(*) FILTER (WHERE v.morno) AS mornos,
        COUNT(*) FILTER (WHERE NOT v.morno) AS frios
      FROM painel.afiliados v CROSS JOIN lim
      WHERE v.recebido_em >= lim.ini AND v.recebido_em < lim.fim`;
    return {
      cadastros: n(linha?.cadastros),
      emAvaliacao: n(linha?.em_avaliacao),
      semAvaliacao: n(linha?.sem_avaliacao),
      aprovados: n(linha?.aprovados),
      recusados: n(linha?.recusados),
      liberados: n(linha?.liberados),
      tempoMedioAvaliacaoHoras: linha?.tempo_medio_horas == null ? null : Math.round(Number(linha.tempo_medio_horas) * 10) / 10,
      mornos: n(linha?.mornos),
      frios: n(linha?.frios),
    };
  }
}

interface LinhaSql {
  cadastros: bigint | number;
  em_avaliacao: bigint | number;
  sem_avaliacao: bigint | number;
  aprovados: bigint | number;
  recusados: bigint | number;
  liberados: bigint | number;
  tempo_medio_horas: string | number | null;
  mornos: bigint | number;
  frios: bigint | number;
}

const n = (v: bigint | number | undefined): number => Number(v ?? 0);
