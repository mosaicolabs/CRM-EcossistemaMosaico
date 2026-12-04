import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type {
  AgrupamentoFunil,
  ConsultaEquipe,
  ConsultaFunil,
  EquipeAtendenteLida,
  EquipeJornadaLida,
  LeitorPainel,
  LinhaFunilLida,
} from "../casos-de-uso/portas.js";
import type { EscopoPainel, FiltrosPainel, JornadaPainel } from "../dominio/escopo.js";
import type { PeriodosDoPainel } from "../dominio/periodo.js";

/**
 * Leitor do painel em SQL. Lê SÓ as visões `painel.funil` e `painel.equipe` (R6). Todo valor do
 * pedido entra como parâmetro; as colunas do agrupamento saem de um mapa fixo (nunca do cliente).
 * Datas locais viram instantes no fuso America/Sao_Paulo, com o fim exclusivo (dia seguinte).
 */
export class LeitorPainelPrisma implements LeitorPainel {
  constructor(private readonly prisma: PrismaClient) {}

  async funil(c: ConsultaFunil): Promise<LinhaFunilLida[]> {
    const { id, nome } = CHAVES[c.agrupamento];
    const linhas = await this.prisma.$queryRaw<LinhaFunilSql[]>`
      WITH lim AS (${limites(c.periodos)})
      SELECT
        f.jornada AS jornada, ${id} AS chave_id, ${nome} AS chave_nome,
        ${contagensDaCoorte(Prisma.sql`f.entrou_em >= lim.ini AND f.entrou_em < lim.fim`, "")},
        ${contagensDaCoorte(Prisma.sql`f.entrou_em >= lim.ini_ant AND f.entrou_em < lim.ini`, "_ant")}
      FROM painel.funil f CROSS JOIN lim
      WHERE f.entrou_em >= lim.ini_ant AND f.entrou_em < lim.fim AND ${condicoes(c.escopo, c.filtros, "f")}
      GROUP BY 1, 2, 3
      ORDER BY ${ORDEM_JORNADA("f")}, 3 NULLS LAST, 2`;
    return linhas.map((l) => ({
      jornada: l.jornada,
      chaveId: l.chave_id,
      chaveNome: l.chave_nome,
      atual: { entradas: n(l.entradas), novos: n(l.novos), emAndamento: n(l.em_andamento), ganhos: n(l.ganhos), perdidos: n(l.perdidos) },
      anterior: {
        entradas: n(l.entradas_ant),
        novos: n(l.novos_ant),
        emAndamento: n(l.em_andamento_ant),
        ganhos: n(l.ganhos_ant),
        perdidos: n(l.perdidos_ant),
      },
    }));
  }

  async equipe(c: ConsultaEquipe): Promise<{ porJornada: EquipeJornadaLida[]; porAtendente: EquipeAtendenteLida[] }> {
    const filtro = condicoes(c.escopo, c.filtros, "e");
    const noPeriodo = Prisma.sql`e.entrou_em >= lim.ini AND e.entrou_em < lim.fim`;
    const aberto = Prisma.sql`e.categoria_base IN ('NOVO', 'EM_ANDAMENTO')`;
    const agora = c.agora;
    // Leads parados e tarefas atrasadas são "agora" (não dependem do período). Tarefas: DISTINCT
    // pelo id da tarefa, nunca por evento.
    const parados = Prisma.sql`COUNT(DISTINCT e.lead_id) FILTER (WHERE ${aberto} AND (e.tarefa_aberta_id IS NULL OR e.tarefa_aberta_vence_em < ${agora}))`;
    const atrasadas = Prisma.sql`COUNT(DISTINCT e.tarefa_aberta_id) FILTER (WHERE ${aberto} AND e.tarefa_aberta_vence_em < ${agora})`;
    const mediana = Prisma.sql`percentile_cont(0.5) WITHIN GROUP (ORDER BY e.minutos_uteis_primeiro_contato) FILTER (WHERE ${noPeriodo})`;

    const porJornada = await this.prisma.$queryRaw<EquipeJornadaSql[]>`
      WITH lim AS (${limites(c.periodos)})
      SELECT
        e.jornada AS jornada,
        ${mediana} AS mediana,
        COUNT(*) FILTER (WHERE ${noPeriodo} AND e.minutos_uteis_primeiro_contato IS NOT NULL) AS medidos,
        COUNT(*) FILTER (WHERE ${noPeriodo} AND e.primeiro_contato_em IS NULL) AS aguardando,
        COUNT(*) FILTER (WHERE ${noPeriodo} AND e.primeiro_contato_em IS NOT NULL AND e.minutos_uteis_primeiro_contato IS NULL) AS sem_horario,
        ${parados} AS parados,
        ${atrasadas} AS atrasadas
      FROM painel.equipe e CROSS JOIN lim
      WHERE ${filtro}
      GROUP BY e.jornada`;

    const porAtendente = await this.prisma.$queryRaw<EquipeAtendenteSql[]>`
      WITH lim AS (${limites(c.periodos)})
      SELECT * FROM (
        SELECT
          e.jornada AS jornada, e.responsavel_id AS responsavel_id, e.responsavel_nome AS responsavel_nome,
          COUNT(*) FILTER (WHERE ${noPeriodo}) AS entradas,
          COUNT(*) FILTER (WHERE ${noPeriodo} AND e.categoria_base = 'GANHO') AS ganhos,
          COUNT(*) FILTER (WHERE ${noPeriodo} AND e.categoria_base = 'PERDIDO') AS perdidos,
          ${mediana} AS mediana,
          ${parados} AS parados,
          ${atrasadas} AS atrasadas
        FROM painel.equipe e CROSS JOIN lim
        WHERE ${filtro}
        GROUP BY e.jornada, e.responsavel_id, e.responsavel_nome
      ) x
      WHERE x.entradas > 0 OR x.parados > 0 OR x.atrasadas > 0
      ORDER BY ${ORDEM_JORNADA("x")}, x.responsavel_nome NULLS LAST, x.responsavel_id`;

    return {
      porJornada: porJornada.map((l) => ({
        jornada: l.jornada,
        medianaMinutosUteis: minutos(l.mediana),
        medidos: n(l.medidos),
        aguardando: n(l.aguardando),
        semHorario: n(l.sem_horario),
        leadsParados: n(l.parados),
        tarefasAtrasadas: n(l.atrasadas),
      })),
      porAtendente: porAtendente.map((l) => ({
        jornada: l.jornada,
        responsavelId: l.responsavel_id as Id | null,
        responsavelNome: l.responsavel_nome,
        entradas: n(l.entradas),
        ganhos: n(l.ganhos),
        perdidos: n(l.perdidos),
        medianaMinutosUteis: minutos(l.mediana),
        leadsParados: n(l.parados),
        tarefasAtrasadas: n(l.atrasadas),
      })),
    };
  }
}

type Contagem = bigint | number;

interface LinhaFunilSql {
  jornada: JornadaPainel;
  chave_id: string | null;
  chave_nome: string | null;
  entradas: Contagem;
  novos: Contagem;
  em_andamento: Contagem;
  ganhos: Contagem;
  perdidos: Contagem;
  entradas_ant: Contagem;
  novos_ant: Contagem;
  em_andamento_ant: Contagem;
  ganhos_ant: Contagem;
  perdidos_ant: Contagem;
}

interface EquipeJornadaSql {
  jornada: JornadaPainel;
  mediana: number | string | null;
  medidos: Contagem;
  aguardando: Contagem;
  sem_horario: Contagem;
  parados: Contagem;
  atrasadas: Contagem;
}

interface EquipeAtendenteSql {
  jornada: JornadaPainel;
  responsavel_id: string | null;
  responsavel_nome: string | null;
  entradas: Contagem;
  ganhos: Contagem;
  perdidos: Contagem;
  mediana: number | string | null;
  parados: Contagem;
  atrasadas: Contagem;
}

const n = (v: Contagem): number => Number(v);
/** Mediana em minutos úteis, com uma casa decimal. */
const minutos = (v: number | string | null): number | null => (v === null ? null : Math.round(Number(v) * 10) / 10);

/** Colunas do agrupamento: mapa fixo (o cliente só escolhe a chave do enum validado). */
const CHAVES: Record<AgrupamentoFunil, { id: Prisma.Sql; nome: Prisma.Sql }> = {
  jornada: { id: Prisma.sql`NULL::text`, nome: Prisma.sql`NULL::text` },
  conta: { id: Prisma.sql`f.conta_id::text`, nome: Prisma.sql`f.conta_nome::text` },
  campanha: { id: Prisma.sql`f.campanha_id::text`, nome: Prisma.sql`f.campanha_nome::text` },
  nicho: { id: Prisma.sql`f.nicho_id::text`, nome: Prisma.sql`f.nicho_nome::text` },
};

const ORDEM_JORNADA = (alias: "f" | "x"): Prisma.Sql =>
  Prisma.sql`array_position(ARRAY['AFILIADO', 'EMPRESA', 'COMPRADOR_PARCEIRO']::text[], ${Prisma.raw(`${alias}.jornada`)})`;

function limites(p: PeriodosDoPainel): Prisma.Sql {
  return Prisma.sql`SELECT
    (${p.atual.inicio}::date)::timestamp AT TIME ZONE 'America/Sao_Paulo' AS ini,
    (${p.atual.fim}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' AS fim,
    (${p.anterior.inicio}::date)::timestamp AT TIME ZONE 'America/Sao_Paulo' AS ini_ant`;
}

function contagensDaCoorte(naCoorte: Prisma.Sql, sufixo: "" | "_ant"): Prisma.Sql {
  const col = (nome: string) => Prisma.raw(`"${nome}${sufixo}"`);
  return Prisma.sql`
    COUNT(*) FILTER (WHERE ${naCoorte}) AS ${col("entradas")},
    COUNT(*) FILTER (WHERE ${naCoorte} AND f.categoria_base = 'NOVO') AS ${col("novos")},
    COUNT(*) FILTER (WHERE ${naCoorte} AND f.categoria_base = 'EM_ANDAMENTO') AS ${col("em_andamento")},
    COUNT(*) FILTER (WHERE ${naCoorte} AND f.categoria_base = 'GANHO') AS ${col("ganhos")},
    COUNT(*) FILTER (WHERE ${naCoorte} AND f.categoria_base = 'PERDIDO') AS ${col("perdidos")}`;
}

/** Escopo (decidido no servidor) e filtros, sempre como parâmetros. Escopo vazio não vê nada. */
function condicoes(escopo: EscopoPainel, filtros: FiltrosPainel, alias: "f" | "e"): Prisma.Sql {
  const col = (nome: string) => Prisma.raw(`${alias}.${nome}`);
  const partes: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (escopo.tipo === "JORNADA") partes.push(Prisma.sql`${col("jornada")} = ${escopo.jornada}`);
  if (escopo.tipo === "CONTAS") {
    if (escopo.contaIds.length === 0) partes.push(Prisma.sql`FALSE`);
    else partes.push(Prisma.sql`${col("conta_id")} IN (${Prisma.join(escopo.contaIds.map((id) => Prisma.sql`${id}::uuid`))})`);
  }
  if (filtros.jornada) partes.push(Prisma.sql`${col("jornada")} = ${filtros.jornada}`);
  if (filtros.contaId) partes.push(Prisma.sql`${col("conta_id")} = ${filtros.contaId}::uuid`);
  if (filtros.campanhaId) partes.push(Prisma.sql`${col("campanha_id")} = ${filtros.campanhaId}::uuid`);
  if (filtros.nichoId) partes.push(Prisma.sql`${col("nicho_id")} = ${filtros.nichoId}::uuid`);
  return Prisma.join(partes, " AND ");
}
