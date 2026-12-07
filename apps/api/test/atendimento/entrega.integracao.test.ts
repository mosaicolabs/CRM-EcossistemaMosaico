import { novoId, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import type { PrismaClient } from "@mosaico-crm/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoParceiros } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import { RegistrarVenda, RepositorioVendasPrisma } from "../../src/modules/vendas/index.js";
import type { SessaoDoPortal } from "../../src/modules/parceiros/index.js";
import { clienteDeTesteDoPortal, leadNoBanco, limparPortal, NOVEMBRO, semearBasePortal, type BasePortal } from "../parceiros/semeadura-portal.js";

// Plano 006, Tarefa C, com o PostgreSQL de teste: a corrida do "Vendeu" duas vezes e a unicidade
// de venda ativa por lead no próprio banco (concorrência não se prova em memória).

let prisma: PrismaClient;
let base: BasePortal;

beforeAll(() => {
  prisma = clienteDeTesteDoPortal();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limparPortal(prisma);
  base = await semearBasePortal(prisma);
  // A conta A passa para o nível 3: só ele registra venda pelo portal.
  await prisma.$executeRaw`UPDATE catalogo.conta SET "nivelPortal" = '3_STATUS' WHERE id = ${base.contaA}::uuid`;
});

describe("atendimento.entrega.integracao", () => {
  it("vendeu_duas_vezes_gera_uma_venda", async () => {
    const leadId = await leadNoBanco(prisma, base, {
      contaId: base.contaA,
      etapaId: base.etapaAndamento,
      criadoEm: NOVEMBRO(3),
      entregueEm: NOVEMBRO(4),
      entreguePorId: base.usuarioCeo,
    });
    const acoes = criarComposicaoParceiros(prisma, { relogio: new RelogioFixo(NOVEMBRO(5)) }).acoes;
    const sessao: SessaoDoPortal & { contaPortalId: Id } = {
      contaId: base.contaA,
      contaPortalId: novoId(),
      nivel: "3_STATUS",
    };
    const pedido = { etapaGanhoId: base.etapaGanho, valorCentavos: 50_000, requestId: "req-vendeu-2x" };

    const [r1, r2] = await Promise.all([
      acoes.registrarVenda(sessao, leadId, pedido),
      acoes.registrarVenda(sessao, leadId, pedido),
    ]);

    const resultados = [r1, r2];
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    const perdedor = resultados.find((r) => !r.ok);
    expect(perdedor).toBeDefined();
    if (perdedor && !perdedor.ok) expect(perdedor.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "LEAD_JA_NA_ETAPA" } });

    const [contagem] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM vendas.venda WHERE "leadId" = ${leadId}::uuid`;
    expect(contagem?.n).toBe(1);
  });

  // Revisão final (item 3): o caminho do índice único (P2002) responde CONFLITO limpo, sem consulta
  // extra na transação abortada (25P02 → 500). Força o caminho: a checagem prévia não vê a venda.
  it("registro_com_indice_unico_devolve_conflito_limpo", async () => {
    const leadId = await leadNoBanco(prisma, base, {
      contaId: base.contaA,
      etapaId: base.etapaAndamento,
      criadoEm: NOVEMBRO(3),
      entregueEm: NOVEMBRO(4),
      entreguePorId: base.usuarioCeo,
    });
    const relogio = new RelogioFixo(NOVEMBRO(5));
    const repo = new RepositorioVendasPrisma(prisma);
    const auditoria = new AuditoriaPrisma(relogio);
    const outbox = new OutboxPrisma();
    const registrar = new RegistrarVenda({ repo, auditoria, outbox, relogio });
    const semPrecheck = new RegistrarVenda({
      repo: {
        registrar: repo.registrar.bind(repo),
        salvar: repo.salvar.bind(repo),
        buscarAtivaDoLead: async () => null,
      },
      auditoria,
      outbox,
      relogio,
    });
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const dados = {
      origem: "PORTAL" as const,
      leadId,
      contaId: base.contaA,
      valorCentavos: 50_000,
      registradaPor: { tipo: "CONTA_PORTAL" as const, id: base.contaA },
      requestId: "req-indice-unico",
    };

    const primeira = await uow.executar((tx) => registrar.executar(tx, dados));
    expect(primeira.ok).toBe(true);

    const segunda = await uow.executar((tx) => semPrecheck.executar(tx, dados));
    expect(segunda.ok).toBe(false);
    if (!segunda.ok) expect(segunda.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "LEAD_JA_NA_ETAPA" } });

    const [contagem] = await prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM vendas.venda WHERE "leadId" = ${leadId}::uuid`;
    expect(contagem?.n).toBe(1);
  });

  it("vendas_unica_ativa_por_lead_no_banco", async () => {
    const leadId = await leadNoBanco(prisma, base, {
      contaId: base.contaA,
      etapaId: base.etapaGanho,
      criadoEm: NOVEMBRO(3),
      entregueEm: NOVEMBRO(4),
      entreguePorId: base.usuarioCeo,
    });
    const inserir = (id: string) =>
      prisma.$executeRaw`INSERT INTO vendas.venda (id, origem, estado, "leadId", "contaId", "valorCentavos",
          "registradaPorTipo", "registradaPorId", "registradaEm", "leadAtivoId")
        VALUES (${id}::uuid, 'PORTAL'::"vendas"."OrigemVenda", 'REGISTRADA'::"vendas"."EstadoVenda", ${leadId}::uuid,
          ${base.contaA}::uuid, 1000, 'CONTA_PORTAL'::"vendas"."RegistradaPorTipo", ${base.contaA}::uuid,
          ${NOVEMBRO(5)}::timestamptz, ${leadId}::uuid)`;
    await inserir(novoId());
    await expect(inserir(novoId())).rejects.toThrow();
  });
});
