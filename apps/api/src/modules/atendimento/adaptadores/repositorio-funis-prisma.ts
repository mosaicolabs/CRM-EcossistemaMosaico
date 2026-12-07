import { Prisma, type PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade } from "../casos-de-uso/portas.js";
import type { DadosAfiliadoLido, RepositorioFunis } from "../casos-de-uso/portas-funis.js";
import { ordenarEtapas, type Etapa, type Funil } from "../dominio/funil.js";
import type { Lead } from "../dominio/lead.js";
import type { ContagemPorCategoria } from "../dominio/metricas.js";
import type { Jornada } from "../dominio/tipos.js";

type Cliente = Prisma.TransactionClient;

const COM_ETAPAS = { etapas: true } as const;
type LinhaFunil = Prisma.FunilGetPayload<{ include: typeof COM_ETAPAS }>;
type LinhaEtapa = Prisma.EtapaGetPayload<object>;
type LinhaLead = Prisma.LeadGetPayload<object>;

async function traduzindo(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    if (typeof erro === "object" && erro !== null && "code" in erro && erro.code === "P2002") {
      throw new ConflitoDeUnicidade();
    }
    throw erro;
  }
}

const etapa = (l: LinhaEtapa): Etapa => ({
  id: l.id as Id,
  funilId: l.funilId as Id,
  nome: l.nome,
  categoriaBase: l.categoriaBase,
  ordem: l.ordem,
  exemploFicticio: l.exemploFicticio,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

const funil = (l: LinhaFunil): Funil => ({
  id: l.id as Id,
  nome: l.nome,
  escopo: l.escopo,
  contaId: l.contaId as Id | null,
  campanhaId: l.campanhaId as Id | null,
  etapas: ordenarEtapas(l.etapas.map(etapa)),
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

const lead = (l: LinhaLead): Lead => ({
  id: l.id as Id,
  jornada: l.jornada,
  contaId: l.contaId as Id,
  ofertaId: l.ofertaId as Id,
  campanhaId: l.campanhaId as Id | null,
  nichoId: l.nichoId as Id | null,
  funilId: l.funilId as Id,
  etapaId: l.etapaId as Id,
  responsavelId: l.responsavelId as Id | null,
  filaId: l.filaId as Id | null,
  naReserva: l.naReserva,
  motivoPerda: l.motivoPerda,
  entregueEm: l.entregueEm,
  entreguePorId: (l.entreguePorId as Id | null) ?? null,
  criadoEm: l.criadoEm,
  atualizadoEm: l.atualizadoEm,
});

const dadosEtapa = (e: Etapa) => ({
  nome: e.nome,
  categoriaBase: e.categoriaBase,
  ordem: e.ordem,
  exemploFicticio: e.exemploFicticio,
  atualizadoEm: e.atualizadoEm,
});

/** Funis, etapas e o esqueleto de leads no schema `atendimento`. Consultas parametrizadas. */
export class RepositorioFunisPrisma implements RepositorioFunis {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  async buscarFunil(id: Id, tx?: Transacao): Promise<Funil | null> {
    const l = await this.c(tx).funil.findUnique({ where: { id }, include: COM_ETAPAS });
    return l ? funil(l) : null;
  }

  async buscarFunilPadrao(tx?: Transacao): Promise<Funil | null> {
    const l = await this.c(tx).funil.findFirst({ where: { escopo: "PADRAO" }, include: COM_ETAPAS });
    return l ? funil(l) : null;
  }

  async buscarFunilDaConta(contaId: Id, tx?: Transacao): Promise<Funil | null> {
    const l = await this.c(tx).funil.findFirst({ where: { escopo: "CONTA", contaId }, include: COM_ETAPAS });
    return l ? funil(l) : null;
  }

  async buscarFunilDaCampanha(campanhaId: Id, tx?: Transacao): Promise<Funil | null> {
    const l = await this.c(tx).funil.findFirst({ where: { escopo: "CAMPANHA", campanhaId }, include: COM_ETAPAS });
    return l ? funil(l) : null;
  }

  async listarFunis(o: { limite: number; deslocamento: number }, tx?: Transacao): Promise<{ itens: Funil[]; total: number }> {
    const c = this.c(tx);
    const [linhas, total] = await Promise.all([
      c.funil.findMany({
        orderBy: [{ escopo: "asc" }, { criadoEm: "asc" }, { id: "asc" }],
        take: o.limite,
        skip: o.deslocamento,
        include: COM_ETAPAS,
      }),
      c.funil.count(),
    ]);
    return { itens: linhas.map(funil), total };
  }

  async criarFunil(tx: Transacao, f: Funil): Promise<void> {
    await traduzindo(() =>
      obterTx(tx).funil.create({
        data: {
          id: f.id,
          nome: f.nome,
          escopo: f.escopo,
          contaId: f.contaId,
          campanhaId: f.campanhaId,
          criadoEm: f.criadoEm,
          atualizadoEm: f.atualizadoEm,
          etapas: { create: f.etapas.map((e) => ({ id: e.id, criadoEm: e.criadoEm, ...dadosEtapa(e) })) },
        },
      }),
    );
  }

  async atualizarFunil(tx: Transacao, f: Funil): Promise<void> {
    await obterTx(tx).funil.update({ where: { id: f.id }, data: { nome: f.nome, atualizadoEm: f.atualizadoEm } });
  }

  async excluirFunil(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).funil.delete({ where: { id } });
  }

  // FOR NO KEY UPDATE: as edições do CEO no funil se serializam entre si sem bloquear a gravação
  // de leads (a chave estrangeira do lead pega FOR KEY SHARE, que não conflita).
  async travarFunil(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT 1 FROM "atendimento"."funil" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`;
  }

  async buscarEtapa(id: Id, tx?: Transacao): Promise<Etapa | null> {
    const l = await this.c(tx).etapa.findUnique({ where: { id } });
    return l ? etapa(l) : null;
  }

  async salvarEtapa(tx: Transacao, e: Etapa): Promise<void> {
    await traduzindo(() =>
      obterTx(tx).etapa.upsert({
        where: { id: e.id },
        // O funil da etapa só entra na criação: nunca muda.
        create: { id: e.id, funilId: e.funilId, criadoEm: e.criadoEm, ...dadosEtapa(e) },
        update: dadosEtapa(e),
      }),
    );
  }

  async excluirEtapa(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).etapa.delete({ where: { id } });
  }

  async travarEtapa(tx: Transacao, id: Id, modo: "compartilhado" | "exclusivo"): Promise<void> {
    const c = obterTx(tx);
    if (modo === "exclusivo") {
      await c.$executeRaw`SELECT 1 FROM "atendimento"."etapa" WHERE "id" = ${id}::uuid FOR UPDATE`;
    } else {
      await c.$executeRaw`SELECT 1 FROM "atendimento"."etapa" WHERE "id" = ${id}::uuid FOR SHARE`;
    }
  }

  contarLeadsNaEtapa(etapaId: Id, tx?: Transacao): Promise<number> {
    return this.c(tx).lead.count({ where: { etapaId } });
  }

  contarLeadsNoFunil(funilId: Id, tx?: Transacao): Promise<number> {
    return this.c(tx).lead.count({ where: { funilId } });
  }

  async leadsNaEtapa(tx: Transacao, etapaId: Id): Promise<Id[]> {
    const linhas = await obterTx(tx).$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "atendimento"."lead" WHERE "etapaId" = ${etapaId}::uuid ORDER BY "id" FOR UPDATE`;
    return linhas.map((l) => l.id as Id);
  }

  async buscarLead(id: Id, tx?: Transacao): Promise<Lead | null> {
    const l = await this.c(tx).lead.findUnique({ where: { id } });
    return l ? lead(l) : null;
  }

  async buscarDadosAfiliado(leadId: Id, tx?: Transacao): Promise<DadosAfiliadoLido | null> {
    const l = await this.c(tx).leadAfiliado.findUnique({
      where: { leadId },
      select: { vendas: true, segmentos: true, pagamento: true, comoConheceu: true, interesseEm: true },
    });
    if (!l) return null;
    return {
      vendas: l.vendas,
      segmentos: [...l.segmentos],
      pagamento: l.pagamento,
      comoConheceu: l.comoConheceu,
      interesse: l.interesseEm !== null,
    };
  }

  async travarLead(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT 1 FROM "atendimento"."lead" WHERE "id" = ${id}::uuid FOR UPDATE`;
  }

  async salvarLead(tx: Transacao, l: Lead): Promise<void> {
    const c = obterTx(tx);
    const mutaveis = {
      funilId: l.funilId,
      etapaId: l.etapaId,
      responsavelId: l.responsavelId,
      naReserva: l.naReserva,
      motivoPerda: l.motivoPerda,
      // Entrega (plano 006, Tarefa C): os dois campos andam juntos (CHECK no banco).
      entregueEm: l.entregueEm,
      entreguePorId: l.entreguePorId,
      atualizadoEm: l.atualizadoEm,
    };
    const existe = (await c.lead.count({ where: { id: l.id } })) > 0;
    if (existe) {
      // Jornada, conta, oferta, campanha, nicho e fila de origem são da origem do lead: não mudam aqui.
      await c.lead.update({ where: { id: l.id }, data: mutaveis });
      return;
    }
    await traduzindo(() =>
      c.lead.create({
        data: {
          id: l.id,
          jornada: l.jornada,
          contaId: l.contaId,
          ofertaId: l.ofertaId,
          campanhaId: l.campanhaId,
          nichoId: l.nichoId,
          filaId: l.filaId,
          criadoEm: l.criadoEm,
          ...mutaveis,
        },
      }),
    );
    if (l.jornada === "AFILIADO") await c.leadAfiliado.create({ data: { leadId: l.id } });
    else if (l.jornada === "EMPRESA") await c.leadEmpresa.create({ data: { leadId: l.id } });
    else await c.leadComprador.create({ data: { leadId: l.id } });
  }

  async contarLeadsPorJornadaECategoria(
    filtro: { contaId?: Id; jornada?: Jornada },
    tx?: Transacao,
  ): Promise<ContagemPorCategoria[]> {
    const condicoes = [Prisma.sql`TRUE`];
    if (filtro.contaId) condicoes.push(Prisma.sql`l."contaId" = ${filtro.contaId}::uuid`);
    if (filtro.jornada) condicoes.push(Prisma.sql`l."jornada" = ${filtro.jornada}::"atendimento"."JornadaAtendimento"`);
    const linhas = await this.c(tx).$queryRaw<{ jornada: Jornada; categoriaBase: ContagemPorCategoria["categoriaBase"]; total: bigint }[]>`
      SELECT l."jornada" AS "jornada", e."categoriaBase" AS "categoriaBase", COUNT(*)::bigint AS "total"
      FROM "atendimento"."lead" l
      JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
      WHERE ${Prisma.join(condicoes, " AND ")}
      GROUP BY l."jornada", e."categoriaBase"`;
    return linhas.map((l) => ({ jornada: l.jornada, categoriaBase: l.categoriaBase, total: Number(l.total) }));
  }
}
