/**
 * Decisão no PostgreSQL de teste (`crm_teste`), com a unidade de trabalho, o outbox e a leitura do
 * catálogo reais (plano 005, Tarefa C; Review Focus 2). EXEMPLO FICTÍCIO: nomes de teste.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import {
  AFILIADO_APROVADO,
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ContasParceiroPorCatalogo,
  Decisoes,
  Entrevistas,
  LeitorDeAfiliadoPorAtendimento,
  Reaberturas,
  RepositorioAfiliadosPrisma,
  type DependenciasAfiliados,
  SistemaComercialManual,
} from "../../src/modules/afiliados/index.js";
import { LeitorDeLeads } from "../../src/modules/atendimento/index.js";
import { ContasParceiroAtivas, RepositorioCatalogoPrisma } from "../../src/modules/catalogo/index.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

const REQUEST_ID = "req-decisao-integracao-1";
const clientes: PrismaClient[] = [];
let prisma: PrismaClient;
const contasCriadas: Id[] = [];

function novoCliente(): PrismaClient {
  const c = criarClientePrisma(urlDoBancoDeTeste());
  clientes.push(c);
  return c;
}

beforeAll(() => {
  prisma = novoCliente();
});

afterAll(async () => {
  await Promise.all(clientes.map((c) => c.$disconnect()));
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.direcionamento, afiliados.decisao, afiliados.entrevista, afiliados.nota_avaliacao, afiliados.marcacao_criterio, afiliados.transicao_avaliacao, afiliados.avaliacao, infra.outbox_evento, auditoria.registro_auditoria CASCADE`;
});

afterEach(async () => {
  if (contasCriadas.length > 0) await prisma.conta.deleteMany({ where: { id: { in: contasCriadas.splice(0) } } });
});

async function conta(tipo: "PARCEIRO" | "INTERNA"): Promise<Id> {
  const id = novoId();
  const agora = new Date("2026-12-03T12:00:00.000Z");
  await prisma.conta.create({ data: { id, tipo, nome: `Conta EXEMPLO FICTÍCIO ${id.slice(0, 8)}`, criadoEm: agora, atualizadoEm: agora } });
  contasCriadas.push(id);
  return id;
}

/** Módulo com banco real; cada chamada pode usar um cliente próprio (conexões e transações separadas). */
function montar(cliente: PrismaClient, m = criarMundoAtendimento()) {
  const relogio = m.acesso.relogio;
  const deps: DependenciasAfiliados = {
    uow: new UnidadeDeTrabalhoPrisma(cliente),
    repo: new RepositorioAfiliadosPrisma(cliente),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(new LeitorDeLeads(m.deps)),
    outbox: new OutboxPrisma(),
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasParceiroPorCatalogo(new ContasParceiroAtivas(new RepositorioCatalogoPrisma(cliente))),
    relogio,
  };
  return {
    m,
    avaliacao: new Avaliacao(deps),
    decisoes: new Decisoes(deps),
    entrevistas: new Entrevistas(deps),
    reaberturas: new Reaberturas(deps),
  };
}

async function contarAprovados(): Promise<number> {
  return prisma.outboxEvento.count({ where: { tipo: AFILIADO_APROVADO } });
}

describe("decisao (PostgreSQL de teste)", () => {
  it("decisao_concorrente_gera_um_evento", async () => {
    const a = montar(novoCliente());
    const b = montar(novoCliente(), a.m);
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const ceo = await a.m.acesso.semear({ perfil: "CEO" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const parceira = await conta("PARCEIRO");
    const aberta = await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);

    // Duas transações reais, em clientes separados, ao mesmo tempo.
    const resultados = await Promise.all([
      a.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID),
      b.decisoes.decidir(lead.id, "APROVAR", [parceira], null, ceo, REQUEST_ID),
    ]);
    const ok = resultados.filter((r) => r.ok);
    const conflitos = resultados.filter((r) => !r.ok);
    expect(ok).toHaveLength(1);
    expect(conflitos).toHaveLength(1);
    expect(conflitos[0]).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_JA_DECIDIDA" } } });

    expect(await contarAprovados()).toBe(1);
    const transicoes = await prisma.transicaoAvaliacao.count({ where: { avaliacaoId: aberta.valor.id } });
    expect(transicoes).toBe(2);
    expect(await prisma.decisao.count({ where: { avaliacaoId: aberta.valor.id } })).toBe(1);
    expect(await prisma.direcionamento.count({ where: { contaId: parceira } })).toBe(1);
    const evento = await prisma.outboxEvento.findFirst({ where: { tipo: AFILIADO_APROVADO } });
    expect(evento?.dados).toEqual({ avaliacaoId: aberta.valor.id, leadId: lead.id, contaIds: [parceira] });
  });

  it("aprovar_e_recusar_ao_mesmo_tempo_da_uma_so_decisao", async () => {
    const a = montar(novoCliente());
    const b = montar(novoCliente(), a.m);
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const parceira = await conta("PARCEIRO");
    const aberta = await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);

    const [x, y] = await Promise.all([
      a.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID),
      b.decisoes.decidir(lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID),
    ]);
    expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
    const final = await prisma.avaliacao.findUnique({ where: { id: aberta.valor.id } });
    expect(await contarAprovados()).toBe(final?.estado === "APROVADO_AGUARDANDO_LIBERACAO" ? 1 : 0);
  });

  it("frente_precisa_ser_conta_parceiro_ativa_no_catalogo_real", async () => {
    const a = montar(novoCliente());
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const interna = await conta("INTERNA");
    const parceira = await conta("PARCEIRO");
    await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);

    for (const frentes of [[interna], [novoId()], [parceira, interna]]) {
      expect(await a.decisoes.decidir(lead.id, "APROVAR", frentes, null, gestor, REQUEST_ID)).toMatchObject({
        ok: false,
        erro: { detalhes: { motivo: "FRENTE_NAO_E_PARCEIRO" } },
      });
    }
    expect(await contarAprovados()).toBe(0);
    expect(await a.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID)).toMatchObject({ ok: true });
  });

  it("entrevista_decisao_e_reabertura_gravadas_sem_texto_na_auditoria_nem_no_evento", async () => {
    const a = montar(novoCliente());
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const parceira = await conta("PARCEIRO");
    await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    const ANOTACAO = "ANOTACAO-SECRETA-BANCO";
    const MOTIVO = "MOTIVO-SECRETO-BANCO";

    const e = await a.entrevistas.registrar(gestor, lead.id, { realizadaEm: new Date("2026-12-01T15:00:00.000Z"), anotacoes: ANOTACAO }, REQUEST_ID);
    expect(e).toMatchObject({ ok: true });
    await a.decisoes.decidir(lead.id, "APROVAR", [parceira], MOTIVO, gestor, REQUEST_ID);
    const reaberta = await a.reaberturas.reabrir(gestor, lead.id, MOTIVO, REQUEST_ID);
    if (!reaberta.ok) throw new Error(reaberta.erro.mensagem);
    expect(reaberta.valor.entrevistas[0]?.anotacoes).toBe(ANOTACAO);
    expect(reaberta.valor.decisoes.map((d) => d.tipo)).toEqual(["APROVAR", "REABRIR"]);
    expect(reaberta.valor.decisoes[0]?.contaIds).toEqual([parceira]);

    const auditoria = JSON.stringify(await prisma.registroAuditoria.findMany());
    const eventos = JSON.stringify(await prisma.outboxEvento.findMany());
    for (const texto of [ANOTACAO, MOTIVO]) {
      expect(auditoria).not.toContain(texto);
      expect(eventos).not.toContain(texto);
    }
    expect(auditoria).toContain("avaliacao_reaberta");
    expect(auditoria).toContain("entrevista_registrada");
  });
});
