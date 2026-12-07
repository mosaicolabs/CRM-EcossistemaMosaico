import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { EtapaDoFunilLida, LinhaLeadEntregue, RepositorioLeadsDoParceiro } from "../casos-de-uso/leads-do-parceiro.js";
import type { CategoriaBase } from "../dominio/funil.js";

type Cliente = PrismaClient | Prisma.TransactionClient;

interface LinhaSql {
  id: string;
  nome: string | null;
  telefone: string | null;
  email: string | null;
  respostas: unknown;
  etapaId: string;
  etapaNome: string;
  categoria: CategoriaBase;
  funilId: string;
  entregueEm: Date;
  campanhaId: string | null;
  nichoId: string | null;
}

const COLUNAS = Prisma.sql`
  l.id, lc.nome, cl.telefone, cl.email, lc.respostas,
  e.id AS "etapaId", e.nome AS "etapaNome", e."categoriaBase"::text AS categoria,
  l."funilId", l."entregueEm", l."campanhaId", l."nichoId"`;

/** Da linha SQL ao tipo do domínio: ids como `Id`, o resto igual. */
function linhaDe(l: LinhaSql): LinhaLeadEntregue {
  return {
    id: l.id as Id,
    nome: l.nome,
    telefone: l.telefone,
    email: l.email,
    respostas: l.respostas,
    etapaId: l.etapaId as Id,
    etapaNome: l.etapaNome,
    categoria: l.categoria,
    funilId: l.funilId as Id,
    entregueEm: l.entregueEm,
    campanhaId: (l.campanhaId as Id | null) ?? null,
    nichoId: (l.nichoId as Id | null) ?? null,
  };
}

/**
 * Leads entregues de uma conta, em SQL parametrizado. Filtros fixos: conta (sempre), jornada
 * COMPRADOR_PARCEIRO e lead já entregue. Período em instantes [inicio, fimExclusivo).
 */
export class RepositorioLeadsDoParceiroPrisma implements RepositorioLeadsDoParceiro {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : this.prisma;
  }

  async listarEntregues(
    contaId: Id,
    filtro: { inicio: Date; fimExclusivo: Date; campanhaId?: Id; nichoId?: Id; limite: number; deslocamento: number },
    tx?: Transacao,
  ): Promise<{ itens: LinhaLeadEntregue[]; total: number }> {
    const condicoes = Prisma.sql`
      l."contaId" = ${contaId}::uuid
      AND l.jornada = 'COMPRADOR_PARCEIRO'
      AND l."entregueEm" IS NOT NULL
      AND l."entregueEm" >= ${filtro.inicio}
      AND l."entregueEm" < ${filtro.fimExclusivo}
      ${filtro.campanhaId ? Prisma.sql`AND l."campanhaId" = ${filtro.campanhaId}::uuid` : Prisma.empty}
      ${filtro.nichoId ? Prisma.sql`AND l."nichoId" = ${filtro.nichoId}::uuid` : Prisma.empty}`;
    const cliente = this.c(tx);
    const [itens, [total]] = await Promise.all([
      cliente.$queryRaw<LinhaSql[]>`
        SELECT ${COLUNAS}
        FROM atendimento.lead l
        JOIN atendimento.etapa e ON e.id = l."etapaId"
        LEFT JOIN atendimento.lead_comprador lc ON lc."leadId" = l.id
        LEFT JOIN atendimento.contato_lead cl ON cl."leadId" = l.id
        WHERE ${condicoes}
        ORDER BY l."entregueEm" DESC, l.id DESC
        LIMIT ${filtro.limite} OFFSET ${filtro.deslocamento}`,
      cliente.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*)::int AS total FROM atendimento.lead l WHERE ${condicoes}`,
    ]);
    return { itens: itens.map(linhaDe), total: total?.total ?? 0 };
  }

  async detalheEntregue(contaId: Id, leadId: Id, tx?: Transacao): Promise<LinhaLeadEntregue | null> {
    const [linha] = await this.c(tx).$queryRaw<LinhaSql[]>`
      SELECT ${COLUNAS}
      FROM atendimento.lead l
      JOIN atendimento.etapa e ON e.id = l."etapaId"
      LEFT JOIN atendimento.lead_comprador lc ON lc."leadId" = l.id
      LEFT JOIN atendimento.contato_lead cl ON cl."leadId" = l.id
      WHERE l.id = ${leadId}::uuid
        AND l."contaId" = ${contaId}::uuid
        AND l.jornada = 'COMPRADOR_PARCEIRO'
        AND l."entregueEm" IS NOT NULL`;
    return linha ? linhaDe(linha) : null;
  }

  async etapasDoFunil(funilId: Id, tx?: Transacao): Promise<EtapaDoFunilLida[]> {
    const linhas = await this.c(tx).$queryRaw<{ id: string; nome: string; categoria: CategoriaBase }[]>`
      SELECT e.id, e.nome, e."categoriaBase"::text AS categoria
      FROM atendimento.etapa e
      WHERE e."funilId" = ${funilId}::uuid
      ORDER BY e.ordem ASC, e.id ASC`;
    return linhas.map((e) => ({ id: e.id as Id, nome: e.nome, categoria: e.categoria }));
  }
}
