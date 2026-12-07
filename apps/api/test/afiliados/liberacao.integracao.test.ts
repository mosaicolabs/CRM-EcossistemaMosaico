/**
 * Liberação no PostgreSQL de teste (`crm_teste`), com a unidade de trabalho e o adaptador manual
 * reais (plano 005, Tarefa D; Review Focus 2). EXEMPLO FICTÍCIO: nomes de teste.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ContasParceiroPorCatalogo,
  Decisoes,
  Liberacoes,
  LeitorDeAfiliadoPorAtendimento,
  RepositorioAfiliadosPrisma,
  SistemaComercialManual,
  type DependenciasAfiliados,
} from "../../src/modules/afiliados/index.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { LeitorDeLeads } from "../../src/modules/atendimento/index.js";
import { ContasParceiroAtivas, RepositorioCatalogoPrisma } from "../../src/modules/catalogo/index.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

const REQUEST_ID = "req-liberacao-integracao-1";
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
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.liberacao, afiliados.direcionamento, afiliados.decisao, afiliados.entrevista, afiliados.nota_avaliacao, afiliados.marcacao_criterio, afiliados.transicao_avaliacao, afiliados.avaliacao, infra.outbox_evento, auditoria.registro_auditoria CASCADE`;
});

afterEach(async () => {
  if (contasCriadas.length > 0) await prisma.conta.deleteMany({ where: { id: { in: contasCriadas.splice(0) } } });
});

async function conta(): Promise<Id> {
  const id = novoId();
  const agora = new Date("2026-12-03T12:00:00.000Z");
  await prisma.conta.create({ data: { id, tipo: "PARCEIRO", nome: `Conta EXEMPLO FICTÍCIO ${id.slice(0, 8)}`, criadoEm: agora, atualizadoEm: agora } });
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
    contas: new ContasParceiroPorCatalogo(new ContasParceiroAtivas(new RepositorioCatalogoPrisma(cliente))),
    sistemaComercial: new SistemaComercialManual(),
    relogio,
  };
  return {
    m,
    avaliacao: new Avaliacao(deps),
    decisoes: new Decisoes(deps),
    liberacoes: new Liberacoes(deps),
  };
}

describe("liberacao (PostgreSQL de teste)", () => {
  it("liberar_duas_vezes_da_conflito", async () => {
    const a = montar(novoCliente());
    const b = montar(novoCliente(), a.m);
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const ceo = await a.m.acesso.semear({ perfil: "CEO" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const parceira = await conta();
    const aberta = await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);
    const decidida = await a.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID);
    if (!decidida.ok) throw new Error(decidida.erro.mensagem);

    // Duas confirmações ao mesmo tempo, em transações separadas: a trava da avaliação resolve.
    const resultados = await Promise.all([
      a.liberacoes.confirmarLiberacao(lead.id, ceo, null, REQUEST_ID),
      b.liberacoes.confirmarLiberacao(lead.id, ceo, "Observação EXEMPLO FICTÍCIO", REQUEST_ID),
    ]);
    const ok = resultados.filter((r) => r.ok);
    const conflitos = resultados.filter((r) => !r.ok);
    expect(ok).toHaveLength(1);
    expect(conflitos).toHaveLength(1);
    expect(conflitos[0]).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "LIBERACAO_JA_CONFIRMADA" } } });

    expect(await prisma.liberacao.count({ where: { avaliacaoId: aberta.valor.id } })).toBe(1);
    expect((await prisma.avaliacao.findUnique({ where: { id: aberta.valor.id } }))?.estado).toBe("LIBERADO");
    expect(await prisma.registroAuditoria.count({ where: { acao: "AFILIADO_LIBERADO" } })).toBe(1);
  });

  it("liberacao_grava_observacao_so_no_modulo", async () => {
    const a = montar(novoCliente());
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const ceo = await a.m.acesso.semear({ perfil: "CEO" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const parceira = await conta();
    const aberta = await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);
    await a.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID);
    const observacao = "Observação EXEMPLO FICTÍCIO para o banco";
    const r = await a.liberacoes.confirmarLiberacao(lead.id, ceo, observacao, REQUEST_ID);
    expect(r.ok).toBe(true);

    const linha = await prisma.liberacao.findUnique({ where: { avaliacaoId: aberta.valor.id } });
    expect(linha).toMatchObject({ confirmadaPor: ceo.id, observacao });
    expect(JSON.stringify(await prisma.registroAuditoria.findMany())).not.toContain(observacao);
    expect(JSON.stringify(await prisma.outboxEvento.findMany())).not.toContain(observacao);
  });
});
