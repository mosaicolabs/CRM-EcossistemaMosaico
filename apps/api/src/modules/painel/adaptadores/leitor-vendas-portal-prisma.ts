import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { LeitorVendasPortal, VendaLidaPortal } from "../casos-de-uso/portal.js";
import type { Periodo } from "../dominio/periodo.js";

interface LinhaTotaisSql {
  quantidade: number;
  valor_centavos: number;
}

interface LinhaVendaSql {
  venda_id: string;
  origem: string;
  valor_centavos: number;
  registrada_em: Date;
}

/**
 * Vendas REGISTRADAS da conta do portal, lidas SÓ pela visão `painel.vendas_conta`. As datas locais
 * (`AAAA-MM-DD`, fim exclusivo no dia seguinte) viram instantes no fuso America/Sao_Paulo, como no
 * leitor do painel. A visão não tem dado pessoal.
 */
export class LeitorVendasPortalPrisma implements LeitorVendasPortal {
  constructor(private readonly prisma: PrismaClient) {}

  async totais(contaId: Id, periodo: Periodo): Promise<{ quantidade: number; valorCentavos: number }> {
    const [linha] = await this.prisma.$queryRaw<LinhaTotaisSql[]>`
      SELECT COUNT(*)::int AS quantidade, COALESCE(SUM(valor_centavos), 0)::float8 AS valor_centavos
      FROM painel.vendas_conta
      WHERE conta_id = ${contaId}::uuid
        AND estado = 'REGISTRADA'
        AND registrada_em >= (${periodo.inicio}::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'
        AND registrada_em < (${periodo.fim}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'`;
    return { quantidade: linha?.quantidade ?? 0, valorCentavos: Number(linha?.valor_centavos ?? 0) };
  }

  async listar(contaId: Id, periodo: Periodo, pagina: { limite: number; deslocamento: number }): Promise<VendaLidaPortal[]> {
    const linhas = await this.prisma.$queryRaw<LinhaVendaSql[]>`
      SELECT venda_id, origem, valor_centavos, registrada_em
      FROM painel.vendas_conta
      WHERE conta_id = ${contaId}::uuid
        AND estado = 'REGISTRADA'
        AND registrada_em >= (${periodo.inicio}::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'
        AND registrada_em < (${periodo.fim}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'
      ORDER BY registrada_em DESC, venda_id
      LIMIT ${pagina.limite}::int OFFSET ${pagina.deslocamento}::int`;
    return linhas.map((l) => ({
      id: l.venda_id as Id,
      origem: l.origem,
      valorCentavos: Number(l.valor_centavos),
      registradaEm: l.registrada_em,
    }));
  }
}
