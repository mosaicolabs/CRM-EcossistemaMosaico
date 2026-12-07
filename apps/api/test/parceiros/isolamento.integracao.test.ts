import express from "express";
import request from "supertest";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { novoId, type Id } from "@mosaico-crm/kernel";
import type { PrismaClient } from "@mosaico-crm/database";
import { criarComposicaoParceiros } from "../../src/composicao.js";
import { naoEncontrado } from "../../src/http/middlewares/nao-encontrado.js";
import { tratarErros } from "../../src/http/middlewares/erros.js";
import { criarRotasParceiros, type SessaoDoPortal } from "../../src/modules/parceiros/index.js";
import { AvisosDoPortal } from "../../src/modules/notificacoes/index.js";
import { RepositorioAvisosPortalEmMemoria } from "../../src/modules/notificacoes/testes/index.js";
import { RelogioDoSistema } from "@mosaico-crm/kernel";
import {
  NOVEMBRO,
  PERIODO_NOVEMBRO,
  clienteDeTesteDoPortal,
  landingNoBanco,
  leadNoBanco,
  limparPortal,
  semearBasePortal,
  type BasePortal,
} from "./semeadura-portal.js";

// Isolamento do portal com o PostgreSQL de teste: as leituras reais (atendimento, painel, catálogo)
// atrás das rotas reais. Parceiro A nunca vê dado de B, e o nível 1 nunca vê dado pessoal.

let prisma: PrismaClient;
let base: BasePortal;
const LEAD_DE = {
  A_ENTREGUE_1: "" as Id,
  A_ENTREGUE_2: "" as Id,
  B_ENTREGUE: "" as Id,
  C_ENTREGUE: "" as Id,
};

const PESSOAL_B = ["Bia EXEMPLO FICTÍCIO", "5511900000005", "bia@example.com"];
const PESSOAL_C = ["Carla EXEMPLO FICTÍCIO", "5511900000006", "carla@example.com"];

beforeAll(() => {
  prisma = clienteDeTesteDoPortal();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limparPortal(prisma);
  base = await semearBasePortal(prisma);
  const entregue = { entreguePorId: base.usuarioCeo };
  LEAD_DE.A_ENTREGUE_1 = await leadNoBanco(prisma, base, {
    contaId: base.contaA,
    etapaId: base.etapaGanho,
    criadoEm: NOVEMBRO(3),
    entregueEm: NOVEMBRO(4),
    ...entregue,
    campanhaId: base.campanhaA,
    nichoId: base.nichoA,
    nome: "Ana EXEMPLO FICTÍCIO",
    telefone: "5511900000001",
    email: "ana@example.com",
    respostas: { faturamento: "faixa-1" },
  });
  LEAD_DE.A_ENTREGUE_2 = await leadNoBanco(prisma, base, {
    contaId: base.contaA,
    etapaId: base.etapaAndamento,
    criadoEm: NOVEMBRO(5),
    entregueEm: NOVEMBRO(6),
    ...entregue,
    nome: "Ana Dois EXEMPLO FICTÍCIO",
    telefone: "5511900000007",
    email: "ana2@example.com",
    respostas: null,
  });
  // Três leads de A que a Mosaico ainda não entregou (contam nos números, não na lista).
  for (const dia of [7, 8, 9]) {
    await leadNoBanco(prisma, base, { contaId: base.contaA, etapaId: base.etapaNovo, criadoEm: NOVEMBRO(dia), nome: `Pendente ${dia} EXEMPLO FICTÍCIO` });
  }
  LEAD_DE.B_ENTREGUE = await leadNoBanco(prisma, base, {
    contaId: base.contaB,
    etapaId: base.etapaGanho,
    criadoEm: NOVEMBRO(10),
    entregueEm: NOVEMBRO(11),
    ...entregue,
    campanhaId: base.campanhaB,
    nichoId: base.nichoB,
    nome: PESSOAL_B[0],
    telefone: PESSOAL_B[1],
    email: PESSOAL_B[2],
    respostas: { p: "de B" },
  });
  LEAD_DE.C_ENTREGUE = await leadNoBanco(prisma, base, {
    contaId: base.contaC,
    etapaId: base.etapaNovo,
    criadoEm: NOVEMBRO(12),
    entregueEm: NOVEMBRO(13),
    ...entregue,
    nome: PESSOAL_C[0],
    telefone: PESSOAL_C[1],
    email: PESSOAL_C[2],
    respostas: { p: "de C" },
  });
  // Um "possível mesmo contato" ligando um lead entregue de A a um lead de B: não pode sair em A.
  await prisma.$executeRaw`INSERT INTO atendimento.possivel_mesmo_contato ("leadId", "outroLeadId", "criadoEm")
    VALUES (${LEAD_DE.A_ENTREGUE_1}::uuid, ${LEAD_DE.B_ENTREGUE}::uuid, ${NOVEMBRO(14)})`;
  await landingNoBanco(prisma, base.contaC, "Landing C EXEMPLO FICTÍCIO", "landing-c-exemplo");
});

/** App mínimo com as rotas REAIS do parceiro e os middlewares de erro do projeto. */
function appDaSessao(sessao: SessaoDoPortal) {
  const parceiros = criarComposicaoParceiros(prisma);
  const consultas = parceiros.consultas;
  const avisosDoPortal = new AvisosDoPortal({ avisosPortal: new RepositorioAvisosPortalEmMemoria(), relogio: new RelogioDoSistema() });
  const app = express();
  app.use((_req, res, next) => {
    res.locals["requestId"] = "req-de-teste";
    res.locals["sessaoPortal"] = sessao;
    next();
  });
  app.use(express.json());
  app.use("/api/portal/v1", criarRotasParceiros(consultas, parceiros.acoes, avisosDoPortal));
  app.use(naoEncontrado);
  app.use(tratarErros({ ambiente: "test" }, pino({ level: "silent" })));
  return app;
}

const semRequestId = (corpo: { erro: Record<string, unknown> }) => ({
  erro: Object.fromEntries(Object.entries(corpo.erro).filter(([chave]) => chave !== "requestId")),
});

describe("parceiros.isolamento (PostgreSQL)", () => {
  it("parceiro_A_pedindo_lead_de_B_recebe_nao_encontrado", async () => {
    const app = appDaSessao({ contaId: base.contaA, nivel: "2_LISTA" });
    const deB = await request(app).get(`/api/portal/v1/leads/${LEAD_DE.B_ENTREGUE}`);
    const inexistente = await request(app).get(`/api/portal/v1/leads/${novoId()}`);
    expect(deB.status).toBe(404);
    expect(deB.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(semRequestId(deB.body)).toEqual(semRequestId(inexistente.body));
    for (const texto of PESSOAL_B) expect(JSON.stringify(deB.body)).not.toContain(texto);
  });

  it("parceiro_A_pedindo_metrica_de_B_recebe_nao_encontrado", async () => {
    const app = appDaSessao({ contaId: base.contaA, nivel: "2_LISTA" });
    const periodo = `inicio=${PERIODO_NOVEMBRO.inicio}&fim=${PERIODO_NOVEMBRO.fim}`;
    const inexistente = await request(app).get(`/api/portal/v1/funil?${periodo}&campanhaId=${novoId()}`);
    const alvos = [
      `/api/portal/v1/resumo?${periodo}&contaId=${base.contaB}`,
      `/api/portal/v1/funil?${periodo}&campanhaId=${base.campanhaB}`,
      `/api/portal/v1/funil?${periodo}&nichoId=${base.nichoB}`,
    ];
    for (const url of alvos) {
      const r = await request(app).get(url);
      expect(r.status, url).toBe(404);
      expect(r.body.erro.codigo, url).toBe("NAO_ENCONTRADO");
      expect(semRequestId(r.body), url).toEqual(semRequestId(inexistente.body));
      expect(JSON.stringify(r.body), url).not.toContain(base.campanhaB);
    }
  });

  it("numeros_contam_todos_lista_so_entregues", async () => {
    const app = appDaSessao({ contaId: base.contaA, nivel: "2_LISTA" });
    const periodo = `inicio=${PERIODO_NOVEMBRO.inicio}&fim=${PERIODO_NOVEMBRO.fim}`;
    const resumo = await request(app).get(`/api/portal/v1/resumo?${periodo}`);
    expect(resumo.status).toBe(200);
    // 2 entregues + 3 pendentes da Mosaico: os números contam os cinco (D8).
    expect(resumo.body.funil[0].atual.entradas).toBe(5);

    const lista = await request(app).get(`/api/portal/v1/leads?${periodo}`);
    expect(lista.status).toBe(200);
    expect(lista.body.total).toBe(2);
    expect(lista.body.itens.map((i: { nome: string }) => i.nome).sort()).toEqual(
      ["Ana Dois EXEMPLO FICTÍCIO", "Ana EXEMPLO FICTÍCIO"].sort(),
    );
    // A lista do parceiro traz o contato do lead entregue dele (o dado que o nível 2 libera).
    expect(lista.body.itens.find((i: { nome: string }) => i.nome === "Ana EXEMPLO FICTÍCIO")).toMatchObject({
      telefone: "5511900000001",
      email: "ana@example.com",
      campanha: "Campanha A EXEMPLO FICTÍCIO",
      nicho: "Nicho A EXEMPLO FICTÍCIO",
    });
  });

  it("portal_nao_revela_possivel_mesmo_contato", async () => {
    const app = appDaSessao({ contaId: base.contaA, nivel: "2_LISTA" });
    const r = await request(app).get(`/api/portal/v1/leads/${LEAD_DE.A_ENTREGUE_1}`);
    expect(r.status).toBe(200);
    const texto = JSON.stringify(r.body).toLowerCase();
    expect(texto).not.toContain("mesmo");
    expect(texto).not.toContain(LEAD_DE.B_ENTREGUE);
  });

  it("nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta", async () => {
    const app = appDaSessao({ contaId: base.contaC, nivel: "1_AGREGADO" });
    const periodo = `inicio=${PERIODO_NOVEMBRO.inicio}&fim=${PERIODO_NOVEMBRO.fim}`;
    for (const url of [`/api/portal/v1/resumo?${periodo}`, `/api/portal/v1/funil?${periodo}`, "/api/portal/v1/landings"]) {
      const r = await request(app).get(url);
      expect(r.status, url).toBe(200);
      for (const texto of PESSOAL_C) expect(JSON.stringify(r.body), url).not.toContain(texto);
    }
    // A conta C tem uma landing: o nível 1 a vê, sem dado de lead.
    const landings = await request(app).get("/api/portal/v1/landings");
    expect(landings.body.itens).toEqual([{ id: expect.any(String), nome: "Landing C EXEMPLO FICTÍCIO", subdominio: "landing-c-exemplo", acessos: null }]);

    const lista = await request(app).get(`/api/portal/v1/leads?${periodo}`);
    expect(lista.status).toBe(403);
    expect(lista.body.erro.codigo).toBe("SEM_PERMISSAO");
    const detalhe = await request(app).get(`/api/portal/v1/leads/${LEAD_DE.C_ENTREGUE}`);
    expect(detalhe.status).toBe(403);
    expect(detalhe.body.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("detalhe_traz_etapas_do_funil_do_lead", async () => {
    const app = appDaSessao({ contaId: base.contaA, nivel: "2_LISTA" });
    const r = await request(app).get(`/api/portal/v1/leads/${LEAD_DE.A_ENTREGUE_1}`);
    expect(r.status).toBe(200);
    // Etapas do funil do próprio lead, em ordem (sem dado pessoal, sem "possível mesmo contato").
    expect(r.body.etapas).toEqual([
      { id: base.etapaNovo, nome: "Novo", categoria: "NOVO" },
      { id: base.etapaAndamento, nome: "Em contato", categoria: "EM_ANDAMENTO" },
      { id: base.etapaGanho, nome: "Ganho", categoria: "GANHO" },
    ]);
    expect(JSON.stringify(r.body)).not.toContain("possivelMesmoContato");
    expect(JSON.stringify(r.body)).not.toContain(LEAD_DE.B_ENTREGUE);
  });
});
