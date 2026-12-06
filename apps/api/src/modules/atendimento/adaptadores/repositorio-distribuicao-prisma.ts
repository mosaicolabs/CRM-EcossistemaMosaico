import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade } from "../casos-de-uso/portas.js";
import type { PosicaoDeTarefa, RepositorioDistribuicao } from "../casos-de-uso/portas-distribuicao.js";
import type { Tarefa } from "../dominio/tarefa.js";

type Cliente = Prisma.TransactionClient;
type LinhaTarefa = Prisma.TarefaGetPayload<object>;

const tarefa = (l: LinhaTarefa): Tarefa => ({
  id: l.id as Id,
  leadId: l.leadId as Id,
  tipo: l.tipo,
  descricao: l.descricao,
  vencimento: l.vencimento,
  estado: l.estado,
  prazoEstouradoEm: l.prazoEstouradoEm,
  encerradaEm: l.encerradaEm,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

/** Ponteiro do rodízio e tarefas no schema `atendimento`. Consultas parametrizadas. */
export class RepositorioDistribuicaoPrisma implements RepositorioDistribuicao {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  async travarRodizio(tx: Transacao, filaId: Id): Promise<Id | null> {
    const c = obterTx(tx);
    // Cria a linha do ponteiro na primeira vez. Com duas transações simultâneas, a segunda espera
    // a primeira no índice único e não insere nada; o SELECT … FOR UPDATE abaixo espera o commit
    // da outra e lê o ponteiro já gravado (READ COMMITTED relê a versão mais nova da linha).
    await c.$executeRaw`
      INSERT INTO "atendimento"."rodizio_fila" ("filaId", "ultimoUsuarioId", "atualizadoEm")
      VALUES (${filaId}::uuid, NULL, now())
      ON CONFLICT ("filaId") DO NOTHING`;
    const linhas = await c.$queryRaw<{ ultimoUsuarioId: string | null }[]>`
      SELECT "ultimoUsuarioId" FROM "atendimento"."rodizio_fila" WHERE "filaId" = ${filaId}::uuid FOR UPDATE`;
    return (linhas[0]?.ultimoUsuarioId ?? null) as Id | null;
  }

  async gravarRodizio(tx: Transacao, filaId: Id, usuarioId: Id, em: Date): Promise<void> {
    await obterTx(tx).rodizioFila.update({ where: { filaId }, data: { ultimoUsuarioId: usuarioId, atualizadoEm: em } });
  }

  async salvarTarefa(tx: Transacao, t: Tarefa): Promise<void> {
    const mutaveis = {
      vencimento: t.vencimento,
      estado: t.estado,
      prazoEstouradoEm: t.prazoEstouradoEm,
      encerradaEm: t.encerradaEm,
      atualizadoEm: t.atualizadoEm,
    };
    try {
      await obterTx(tx).tarefa.upsert({
        where: { id: t.id },
        // Lead, tipo e descrição são da criação.
        create: { id: t.id, leadId: t.leadId, tipo: t.tipo, descricao: t.descricao, criadoEm: t.criadoEm, ...mutaveis },
        update: mutaveis,
      });
    } catch (erro) {
      if (typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002") {
        throw new ConflitoDeUnicidade();
      }
      throw erro;
    }
  }

  async buscarTarefa(id: Id, tx?: Transacao): Promise<Tarefa | null> {
    const l = await this.c(tx).tarefa.findUnique({ where: { id } });
    return l ? tarefa(l) : null;
  }

  async travarTarefa(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT 1 FROM "atendimento"."tarefa" WHERE "id" = ${id}::uuid FOR UPDATE`;
  }

  async tarefaAbertaDoLead(leadId: Id, tx?: Transacao): Promise<Tarefa | null> {
    const l = await this.c(tx).tarefa.findFirst({ where: { leadId, estado: "ABERTA" } });
    return l ? tarefa(l) : null;
  }

  async vencidasSemAlerta(
    instante: Date,
    limite: number,
    depois?: PosicaoDeTarefa,
  ): Promise<Array<{ tarefaId: Id; leadId: Id; vencimento: Date }>> {
    const linhas = await this.prisma.tarefa.findMany({
      where: {
        estado: "ABERTA",
        prazoEstouradoEm: null,
        vencimento: { lte: instante },
        ...(depois
          ? { OR: [{ vencimento: { gt: depois.vencimento } }, { vencimento: depois.vencimento, id: { gt: depois.id } }] }
          : {}),
      },
      orderBy: [{ vencimento: "asc" }, { id: "asc" }],
      take: limite,
      select: { id: true, leadId: true, vencimento: true },
    });
    return linhas.map((l) => ({ tarefaId: l.id as Id, leadId: l.leadId as Id, vencimento: l.vencimento }));
  }
}
