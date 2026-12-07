/**
 * Regra de nota versionada e notas gravadas no PostgreSQL de teste (`crm_teste`), plano 005, Tarefa
 * B. Uma regra ativa por vez (índice único parcial), versões sequenciais e notas antigas intactas.
 * EXEMPLO FICTÍCIO: pesos e nomes de teste, sem dado real.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { ContasDeParceiroEmMemoria } from "../../src/modules/afiliados/testes/index.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  LeitorDeAfiliadoPorAtendimento,
  RegrasNota,
  RepositorioAfiliadosPrisma,
  type DependenciasAfiliados,
  SistemaComercialManual,
} from "../../src/modules/afiliados/index.js";
import { LeitorDeLeads } from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { PESOS_TESTE } from "./mundo.js";

const REQUEST_ID = "req-regras-nota-integracao-1";
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.nota_avaliacao, afiliados.regra_nota, afiliados.marcacao_criterio, afiliados.transicao_avaliacao, afiliados.avaliacao, afiliados.criterio, auditoria.registro_auditoria CASCADE`;
});

/** Módulo com o repositório Prisma real; a leitura do lead vem do mundo em memória do atendimento. */
function montar() {
  const m = criarMundoAtendimento();
  const relogio = m.acesso.relogio;
  const deps: DependenciasAfiliados = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioAfiliadosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(new LeitorDeLeads(m.deps)),
    outbox: new OutboxPrisma(),
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasDeParceiroEmMemoria(),
    relogio,
  };
  return { m, regras: new RegrasNota(deps), avaliacao: new Avaliacao(deps) };
}

const DADOS = { vendas: "atual", segmentos: ["comercio", "industria"], pagamento: "mei", comoConheceu: "indicacao", interesse: true } as const;

describe("regras e notas (PostgreSQL de teste)", () => {
  it("publicar_desativa_anterior_na_mesma_transacao", async () => {
    const { m, regras } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    expect((await regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID)).ok).toBe(true);
    expect((await regras.publicarNovaVersao(ceo, PESOS_TESTE, 5, REQUEST_ID)).ok).toBe(true);

    const linhas = await prisma.regraNota.findMany({ orderBy: { versao: "asc" }, select: { versao: true, ativa: true } });
    expect(linhas).toEqual([
      { versao: 1, ativa: false },
      { versao: 2, ativa: true },
    ]);
  });

  it("regra_unica_ativa_no_banco", async () => {
    const { m, regras } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    await regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID);
    // Mesmo sem o caso de uso, o banco recusa uma segunda regra ativa.
    await expect(
      prisma.regraNota.create({
        data: { id: novoId(), versao: 99, ativa: true, pesos: {}, bonusMorno: 0, criadaEm: new Date(), criadaPor: novoId() },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("publicar_em_corrida_gera_versoes_sequenciais", async () => {
    const { m, regras } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    const [a, b] = await Promise.all([
      regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID),
      regras.publicarNovaVersao(ceo, PESOS_TESTE, 7, REQUEST_ID),
    ]);
    expect(a.ok && b.ok).toBe(true);
    const linhas = await prisma.regraNota.findMany({ orderBy: { versao: "asc" }, select: { versao: true, ativa: true } });
    expect(linhas).toEqual([
      { versao: 1, ativa: false },
      { versao: 2, ativa: true },
    ]);
  });

  it("nota_gravada_com_versao_persistida_e_antiga_intacta", async () => {
    const { m, regras, avaliacao } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });
    m.funisRepo.gravarDadosAfiliado(lead.id, { ...DADOS, segmentos: [...DADOS.segmentos] });
    await regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID);
    const aberta = await avaliacao.abrir(ceo, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error("setup");
    expect(aberta.valor.notas).toHaveLength(1);

    const gravada = await prisma.notaAvaliacao.findFirstOrThrow({ where: { avaliacaoId: aberta.valor.id } });
    expect(gravada).toMatchObject({ regraVersao: 1, total: 30 + 10 + 10 + 20 + 15 + 12 });
    // Parcelas em JSON validado: só campo, valor e pontos.
    expect(gravada.parcelas).toEqual(
      expect.arrayContaining([{ campo: "interesse", valor: "morno", pontos: 12 }]),
    );

    await regras.publicarNovaVersao(ceo, { ...PESOS_TESTE, vendas: { atual: 1 } }, 0, REQUEST_ID);
    const recalculada = await avaliacao.recalcularNota(ceo, lead.id, REQUEST_ID);
    if (!recalculada.ok) throw new Error("setup");
    expect(recalculada.valor.notas.map((n) => n.regraVersao)).toEqual([1, 2]);

    const antiga = await prisma.notaAvaliacao.findUniqueOrThrow({ where: { id: gravada.id } });
    expect(antiga).toEqual(gravada);
  });

  it("recalculo_no_mesmo_ms_mantem_a_ultima_vigente", async () => {
    // Relógio fixo: as três notas têm o mesmo `calculadaEm`. A vigente tem de ser sempre a última gravada.
    const { m, regras, avaliacao } = montar();
    const ceo = await m.acesso.semear({ perfil: "CEO" });
    const lead = await m.novoLeadDeTeste({ jornada: "AFILIADO" });
    m.funisRepo.gravarDadosAfiliado(lead.id, { ...DADOS, segmentos: [...DADOS.segmentos] });
    await regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID);

    const abertura = await avaliacao.abrir(ceo, lead.id, REQUEST_ID);
    if (!abertura.ok) throw new Error("setup");
    const r2 = await avaliacao.recalcularNota(ceo, lead.id, REQUEST_ID);
    if (!r2.ok) throw new Error("setup");
    const r3 = await avaliacao.recalcularNota(ceo, lead.id, REQUEST_ID);
    if (!r3.ok) throw new Error("setup");

    const n1 = abertura.valor.notas[0]?.id;
    const n2 = r2.valor.notas[1]?.id;
    const n3 = r3.valor.notas[2]?.id;
    expect(r3.valor.notas.map((n) => n.id)).toEqual([n1, n2, n3]);
    const lidas = await avaliacao.obter(ceo, lead.id);
    if (!lidas.ok || !lidas.valor) throw new Error("setup");
    expect(lidas.valor.notas.map((n) => n.id)).toEqual([n1, n2, n3]);
  });
});
