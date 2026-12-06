import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import {
  ConflitoDeUnicidade,
  type MembroDaCarteira,
  type Pagina,
  type Paginacao,
  type RepositorioAtendimento,
} from "../casos-de-uso/portas.js";
import type { Atendente } from "../dominio/atendente.js";
import type { Fila } from "../dominio/fila.js";
import { validarGrade, type IntervaloSemanal } from "../dominio/horario.js";

type Cliente = Prisma.TransactionClient;

/** Chave fixa do advisory lock que serializa o seed do atendimento. */
const CHAVE_TRAVA_SEED = 7_310_003;
const ORDEM = [{ criadoEm: "asc" as const }, { id: "asc" as const }];

function codigoPrisma(erro: unknown): string | undefined {
  if (typeof erro === "object" && erro !== null && "code" in erro && typeof erro.code === "string") {
    return erro.code;
  }
  return undefined;
}

async function traduzindo(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    if (codigoPrisma(erro) === "P2002") throw new ConflitoDeUnicidade();
    throw erro;
  }
}

/**
 * Lê a grade gravada em JSON. O banco só recebe grades validadas pelo domínio; se algo inválido
 * aparecer (edição manual), vale como "não configurado" (falha fechada: ninguém fica disponível).
 */
function grade(json: Prisma.JsonValue | null): IntervaloSemanal[] | null {
  if (json === null || !Array.isArray(json)) return null;
  const r = validarGrade(json as unknown as IntervaloSemanal[]);
  return r.ok ? r.valor : null;
}

/** Grade → JSON; "não configurado" vira o NULL do banco (`Prisma.DbNull`). */
const paraJson = (g: IntervaloSemanal[] | null): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  g === null ? Prisma.DbNull : g.map((i) => ({ dia: i.dia, inicio: i.inicio, fim: i.fim }));

const COM_CONTAS = { contas: { select: { contaId: true }, orderBy: { contaId: "asc" as const } } };
type LinhaFila = Prisma.FilaGetPayload<{ include: typeof COM_CONTAS }>;

function fila(l: LinhaFila): Fila {
  return {
    id: l.id as Id,
    nome: l.nome,
    reserva: l.reserva,
    jornada: l.jornada,
    contas: l.contas.map((c) => c.contaId as Id),
    horario: grade(l.horario),
    prazoPrimeiroContatoMin: l.prazoPrimeiroContatoMin,
    estado: l.estado,
    autoRedistribuir: l.autoRedistribuir,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

export class RepositorioAtendimentoPrisma implements RepositorioAtendimento {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  async buscarFila(id: Id, tx?: Transacao): Promise<Fila | null> {
    const l = await this.c(tx).fila.findUnique({ where: { id }, include: COM_CONTAS });
    return l ? fila(l) : null;
  }

  async buscarFilaReserva(tx?: Transacao): Promise<Fila | null> {
    const l = await this.c(tx).fila.findFirst({ where: { reserva: true }, include: COM_CONTAS });
    return l ? fila(l) : null;
  }

  async listarFilas(o: Paginacao, tx?: Transacao): Promise<Pagina<Fila>> {
    const c = this.c(tx);
    const [linhas, total] = await Promise.all([
      c.fila.findMany({ orderBy: ORDEM, take: o.limite, skip: o.deslocamento, include: COM_CONTAS }),
      c.fila.count(),
    ]);
    return { itens: linhas.map(fila), total };
  }

  async salvarFila(tx: Transacao, v: Fila): Promise<void> {
    const c = obterTx(tx);
    const dados = {
      nome: v.nome,
      horario: paraJson(v.horario),
      prazoPrimeiroContatoMin: v.prazoPrimeiroContatoMin,
      estado: v.estado,
      autoRedistribuir: v.autoRedistribuir,
      atualizadoEm: v.atualizadoEm,
    };
    await traduzindo(() =>
      c.fila.upsert({
        where: { id: v.id },
        // Reserva e jornada só entram na criação: nunca mudam.
        create: { id: v.id, reserva: v.reserva, jornada: v.jornada, criadoEm: v.criadoEm, ...dados },
        update: dados,
      }),
    );
    await c.filaConta.deleteMany({ where: { filaId: v.id, contaId: { notIn: v.contas } } });
    if (v.contas.length > 0) {
      await c.filaConta.createMany({
        data: v.contas.map((contaId) => ({ filaId: v.id, contaId })),
        skipDuplicates: true,
      });
    }
  }

  // FOR NO KEY UPDATE: serializa as decisões sobre a fila sem bloquear a gravação de leads que
  // apontam para ela (a chave estrangeira do lead pega FOR KEY SHARE, que não conflita).
  async travarFila(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT 1 FROM "atendimento"."fila" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`;
  }

  async listarMembros(filaId: Id, tx?: Transacao): Promise<MembroDaCarteira[]> {
    const linhas = await this.c(tx).filaMembro.findMany({
      where: { filaId },
      orderBy: [{ desde: "asc" }, { usuarioId: "asc" }],
    });
    return linhas.map((l) => ({ usuarioId: l.usuarioId as Id, desde: l.desde }));
  }

  async adicionarMembro(tx: Transacao, filaId: Id, usuarioId: Id, desde: Date): Promise<void> {
    await traduzindo(() => obterTx(tx).filaMembro.create({ data: { filaId, usuarioId, desde } }));
  }

  async removerMembro(tx: Transacao, filaId: Id, usuarioId: Id): Promise<boolean> {
    const r = await obterTx(tx).filaMembro.deleteMany({ where: { filaId, usuarioId } });
    return r.count > 0;
  }

  async filasDoMembro(usuarioId: Id, tx?: Transacao): Promise<Id[]> {
    const linhas = await this.c(tx).filaMembro.findMany({ where: { usuarioId }, select: { filaId: true }, orderBy: { filaId: "asc" } });
    return linhas.map((l) => l.filaId as Id);
  }

  async buscarAtendente(usuarioId: Id, tx?: Transacao): Promise<Atendente | null> {
    const l = await this.c(tx).atendente.findUnique({ where: { usuarioId } });
    if (!l) return null;
    return {
      usuarioId: l.usuarioId as Id,
      disponivel: l.disponivel,
      horarioTrabalho: grade(l.horarioTrabalho),
      atualizadoEm: l.atualizadoEm,
    };
  }

  async salvarAtendente(tx: Transacao, a: Atendente): Promise<void> {
    const dados = { disponivel: a.disponivel, horarioTrabalho: paraJson(a.horarioTrabalho), atualizadoEm: a.atualizadoEm };
    await obterTx(tx).atendente.upsert({
      where: { usuarioId: a.usuarioId },
      create: { usuarioId: a.usuarioId, ...dados },
      update: dados,
    });
  }

  async travarSeed(tx: Transacao): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_SEED})`;
  }

  async seedAplicado(versao: number, tx: Transacao): Promise<boolean> {
    return (await obterTx(tx).seedAtendimento.findUnique({ where: { versao } })) !== null;
  }

  async registrarSeed(tx: Transacao, versao: number, aplicadoEm: Date): Promise<void> {
    await traduzindo(() => obterTx(tx).seedAtendimento.create({ data: { versao, aplicadoEm } }));
  }
}
