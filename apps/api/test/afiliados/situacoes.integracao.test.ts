/**
 * Porta `SituacoesDeAvaliacao` no PostgreSQL de teste (plano 005, Tarefa F). A decisão vigente é a
 * última gravada: uma reabertura tira o lead dos aprovados da conta antiga. EXEMPLO FICTÍCIO.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { AuditoriaPrisma } from "../../src/modules/acesso/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ContasParceiroPorCatalogo,
  Decisoes,
  LeitorDeAfiliadoPorAtendimento,
  Reaberturas,
  RepositorioAfiliadosPrisma,
  SistemaComercialManual,
  SituacoesDeAvaliacaoPrisma,
  type DependenciasAfiliados,
} from "../../src/modules/afiliados/index.js";
import { LeitorDeLeads } from "../../src/modules/atendimento/index.js";
import { ContasParceiroAtivas, RepositorioCatalogoPrisma } from "../../src/modules/catalogo/index.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

const REQUEST_ID = "req-situacoes-integracao-1";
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

async function conta(): Promise<Id> {
  const id = novoId();
  const agora = new Date("2026-12-03T12:00:00.000Z");
  await prisma.conta.create({ data: { id, tipo: "PARCEIRO", nome: `Conta EXEMPLO FICTÍCIO ${id.slice(0, 8)}`, criadoEm: agora, atualizadoEm: agora } });
  contasCriadas.push(id);
  return id;
}

/** Módulo com banco real para a avaliação; os leads vêm do mundo de teste do atendimento. */
function montar(m = criarMundoAtendimento()) {
  const relogio = m.acesso.relogio;
  const deps: DependenciasAfiliados = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioAfiliadosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(new LeitorDeLeads(m.deps)),
    outbox: new OutboxPrisma(),
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasParceiroPorCatalogo(new ContasParceiroAtivas(new RepositorioCatalogoPrisma(prisma))),
    relogio,
  };
  return {
    m,
    avaliacao: new Avaliacao(deps),
    decisoes: new Decisoes(deps),
    reaberturas: new Reaberturas(deps),
  };
}

describe("situacoes de avaliacao (PostgreSQL de teste)", () => {
  it("situacoes_por_leads_completa_o_que_falta_com_sem_avaliacao", async () => {
    const a = montar();
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const comAvaliacao = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const semAvaliacao = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const aberta = await a.avaliacao.abrir(gestor, comAvaliacao.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);

    const porta = new SituacoesDeAvaliacaoPrisma(prisma);
    const mapa = await porta.situacoesPorLeads([comAvaliacao.id, semAvaliacao.id]);
    expect(mapa.get(comAvaliacao.id)).toBe("EM_AVALIACAO");
    expect(mapa.get(semAvaliacao.id)).toBe("SEM_AVALIACAO");
    expect(mapa.size).toBe(2);
  });

  it("leads_por_filtro_usa_a_decisao_vigente", async () => {
    const a = montar();
    const gestor = await a.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const lead = await a.m.novoLeadDeTeste({ jornada: "AFILIADO" });
    const contaA = await conta();
    const contaB = await conta();
    const aberta = await a.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);
    const aprovada = await a.decisoes.decidir(lead.id, "APROVAR", [contaA], null, gestor, REQUEST_ID);
    if (!aprovada.ok) throw new Error(aprovada.erro.mensagem);

    const porta = new SituacoesDeAvaliacaoPrisma(prisma);
    expect(await porta.leadsPorFiltro({ contaDirecionadaId: contaA })).toEqual([lead.id]);
    expect(await porta.leadsPorFiltro({ contaDirecionadaId: contaB })).toEqual([]);

    // Reaberta e aprovada de novo para a conta B: a conta A deixa de contar, a B passa a contar.
    const reaberta = await a.reaberturas.reabrir(gestor, lead.id, "Motivo de teste", REQUEST_ID);
    if (!reaberta.ok) throw new Error(reaberta.erro.mensagem);
    expect(await porta.leadsPorFiltro({ contaDirecionadaId: contaA })).toEqual([]);
    const nova = await a.decisoes.decidir(lead.id, "APROVAR", [contaB], null, gestor, REQUEST_ID);
    if (!nova.ok) throw new Error(nova.erro.mensagem);
    expect(await porta.leadsPorFiltro({ contaDirecionadaId: contaA })).toEqual([]);
    expect(await porta.leadsPorFiltro({ contaDirecionadaId: contaB })).toEqual([lead.id]);

    // Só por situação, e sem filtro (todos os leads com avaliação).
    expect(await porta.leadsPorFiltro({ situacao: "APROVADO_AGUARDANDO_LIBERACAO" })).toEqual([lead.id]);
    expect(await porta.leadsPorFiltro({ situacao: "EM_AVALIACAO" })).toEqual([]);
    expect(await porta.leadsPorFiltro({})).toEqual([lead.id]);
  });
});
