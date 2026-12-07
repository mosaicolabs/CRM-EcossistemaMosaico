import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { respostaPainelAfiliados } from "@mosaico-crm/contracts";
import { criarComposicaoPainel } from "../../src/composicao.js";
import type { AtorPainel } from "../../src/modules/painel/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

// Dados fixos, EXEMPLO FICTÍCIO: nenhum nome, conta ou número real.
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.avaliacao, afiliados.decisao, afiliados.direcionamento, atendimento.lead, atendimento.etapa, atendimento.funil, catalogo.conta, infra.outbox_evento CASCADE`;
}

const NOV = { inicio: "2026-11-01", fim: "2026-11-30" };
const AGORA = new Date("2026-12-07T13:00:00.000Z");
const ceo: AtorPainel = { id: novoId(), perfil: "CEO", estado: "ATIVO", contasNaCarteira: [], podeVerAfiliados: true, podeVerPainel: true };

const ids = { conta: novoId(), funil: novoId(), etapa: novoId() };

async function semearBase(): Promise<void> {
  const t = new Date("2026-10-01T12:00:00.000Z");
  await prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "criadoEm", "atualizadoEm") VALUES (${ids.conta}::uuid, 'PARCEIRO', 'Conta EXEMPLO FICTÍCIO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm") VALUES (${ids.funil}::uuid, 'Padrão', 'PADRAO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.etapa (id, "funilId", nome, "categoriaBase", ordem, "criadoEm", "atualizadoEm")
    VALUES (${ids.etapa}::uuid, ${ids.funil}::uuid, 'Novo', 'NOVO'::"atendimento"."CategoriaBaseEtapa", 0, ${t}, ${t})`;
}

/** Lead AFILIADO com o sinal "morno" opcional (lead_afiliado.interesseEm). */
async function leadAfiliado(criadoEm: Date, morno = false): Promise<Id> {
  const id = novoId();
  await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, 'AFILIADO'::"atendimento"."JornadaAtendimento", ${ids.conta}::uuid, ${novoId()}::uuid, ${ids.funil}::uuid, ${ids.etapa}::uuid, ${criadoEm}, ${criadoEm})`;
  await prisma.$executeRaw`INSERT INTO atendimento.lead_afiliado ("leadId", jornada, frente, "interesseProduto", "interesseOrigem", "interesseEm")
    VALUES (${id}::uuid, 'AFILIADO'::"atendimento"."JornadaAtendimento", 'free', ${morno ? "free" : null}, ${morno ? "formulario" : null}, ${morno ? criadoEm : null})`;
  return id;
}

async function avaliacao(leadId: Id, estado: string): Promise<Id> {
  const id = novoId();
  const t = new Date("2026-11-01T12:00:00.000Z");
  await prisma.$executeRaw`INSERT INTO afiliados.avaliacao (id, "leadId", estado, "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, ${leadId}::uuid, ${estado}::"afiliados"."EstadoAvaliacao", ${t}, ${t})`;
  return id;
}

async function decisao(avaliacaoId: Id, tipo: "APROVAR" | "RECUSAR" | "REABRIR", em: Date): Promise<void> {
  await prisma.$executeRaw`INSERT INTO afiliados.decisao (id, "avaliacaoId", tipo, "atorId", "decididaEm")
    VALUES (${novoId()}::uuid, ${avaliacaoId}::uuid, ${tipo}::"afiliados"."TipoDecisao", ${novoId()}::uuid, ${em})`;
}

function painel() {
  return criarComposicaoPainel(prisma, { relogio: new RelogioFixo(AGORA) }).casosDeUso.afiliados;
}

describe("painel.afiliados.integracao (PostgreSQL)", () => {
  beforeEach(async () => {
    await limpar();
    await semearBase();
  });

  it("tempo_de_avaliacao_do_recebimento_a_decisao", async () => {
    // Cadastro em 10/11 às 10h (UTC). Primeira decisão APROVAR em 11/11 às 10h: 24 h corridas.
    const recebido = new Date("2026-11-10T10:00:00.000Z");
    const a = await leadAfiliado(recebido);
    const avA = await avaliacao(a, "APROVADO_AGUARDANDO_LIBERACAO");
    await decisao(avA, "APROVAR", new Date("2026-11-11T10:00:00.000Z"));
    // Reaberta e recusada depois: a primeira decisão (APROVAR) é a que conta.
    await decisao(avA, "REABRIR", new Date("2026-11-12T10:00:00.000Z"));
    await decisao(avA, "RECUSAR", new Date("2026-11-20T10:00:00.000Z"));
    // Cadastro em 20/11 às 8h, recusado às 20h do mesmo dia: 12 h.
    const b = await leadAfiliado(new Date("2026-11-20T08:00:00.000Z"));
    const avB = await avaliacao(b, "RECUSADO");
    await decisao(avB, "RECUSAR", new Date("2026-11-20T20:00:00.000Z"));
    // Cadastro sem decisão: não entra na média.
    await leadAfiliado(new Date("2026-11-22T08:00:00.000Z"));

    const r = await painel().resumo(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    respostaPainelAfiliados.parse(r.valor);
    // Média de 24 h e 12 h = 18 h.
    expect(r.valor.tempoMedioAvaliacaoHoras).toBe(18);
    expect(r.valor.cadastros).toBe(3);
  });

  it("mornos_contados_pelo_sinal_interesse", async () => {
    await leadAfiliado(new Date("2026-11-03T12:00:00.000Z"), true);
    await leadAfiliado(new Date("2026-11-04T12:00:00.000Z"), true);
    await leadAfiliado(new Date("2026-11-05T12:00:00.000Z"));
    // Fora do período: não conta.
    await leadAfiliado(new Date("2026-10-05T12:00:00.000Z"), true);

    const r = await painel().resumo(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.mornos).toBe(2);
    expect(r.valor.frios).toBe(1);
    expect(r.valor.cadastros).toBe(3);
  });

  it("estados_contados_pelo_estado_atual_e_sem_avaliacao", async () => {
    const recebido = new Date("2026-11-06T12:00:00.000Z");
    await avaliacao(await leadAfiliado(recebido), "EM_AVALIACAO");
    await avaliacao(await leadAfiliado(recebido), "COMPLEMENTO_PEDIDO");
    await avaliacao(await leadAfiliado(recebido), "LIBERADO");
    await leadAfiliado(recebido);

    const r = await painel().resumo(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor).toMatchObject({ cadastros: 4, emAvaliacao: 2, liberados: 1, aprovados: 0, recusados: 0, semAvaliacao: 1 });
  });

  it("visao_afiliados_sem_dado_pessoal", async () => {
    // Colunas exatas da visão: só ids, datas, estado e o booleano morno. Nenhum nome, contato ou texto.
    const colunas = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'painel' AND table_name = 'afiliados' ORDER BY ordinal_position`;
    expect(colunas.map((c) => c.column_name)).toEqual(["lead_id", "recebido_em", "estado_avaliacao", "primeira_decisao_em", "morno"]);
  });

  it("afiliados_nunca_somados_com_outras_jornadas", async () => {
    await leadAfiliado(new Date("2026-11-03T12:00:00.000Z"));
    // Lead de outra jornada na mesma conta e período: a visão não o enxerga.
    const outro = novoId();
    await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "criadoEm", "atualizadoEm")
      VALUES (${outro}::uuid, 'COMPRADOR_PARCEIRO'::"atendimento"."JornadaAtendimento", ${ids.conta}::uuid, ${novoId()}::uuid, ${ids.funil}::uuid, ${ids.etapa}::uuid, ${new Date("2026-11-03T12:00:00.000Z")}, ${new Date("2026-11-03T12:00:00.000Z")})`;
    const r = await painel().resumo(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.cadastros).toBe(1);
  });
});
