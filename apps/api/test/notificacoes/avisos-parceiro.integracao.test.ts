import express from "express";
import request from "supertest";
import { pino } from "pino";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RelogioFixo, novoId, type Id } from "@mosaico-crm/kernel";
import type { PrismaClient } from "@mosaico-crm/database";
import { criarComposicaoAvisosParceiro } from "../../src/composicao.js";
import { EmailFalso } from "../../src/modules/notificacoes/adaptadores/email-falso.js";
import { SemearModelos } from "../../src/modules/notificacoes/casos-de-uso/semear-modelos.js";
import { RepositorioModelosPrisma } from "../../src/modules/notificacoes/adaptadores/modelos-prisma.js";
import { criarRotasParceiros, type ConsultasPortal } from "../../src/modules/parceiros/index.js";
import type { Portal } from "../../src/modules/parceiros/index.js";
import { tratarErros } from "../../src/http/middlewares/erros.js";
import { naoEncontrado } from "../../src/http/middlewares/nao-encontrado.js";
import { clienteDeTesteDoPortal, limparPortal, semearBasePortal, type BasePortal } from "../parceiros/semeadura-portal.js";

// Avisos ao parceiro com o PostgreSQL de teste (`crm_teste`): entrega repetida não duplica, conta
// bloqueada não recebe, e o nível 1 não vê o id do lead nem pela API.

const URL_PORTAL = "https://portal.exemplo.test";
const INSTANTE = new Date("2026-12-07T12:00:00.000Z");

let prisma: PrismaClient;
let base: BasePortal;

beforeAll(() => {
  prisma = clienteDeTesteDoPortal();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limparAvisosParceiro(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE notificacoes.aviso_portal, notificacoes.envio_email, notificacoes.modelo_mensagem, acesso.conta_portal`;
}

/** Conta de portal no banco (ATIVA ou BLOQUEADA), vinculada à conta do catálogo. */
async function contaPortalNoBanco(contaId: Id, estado: "ATIVA" | "BLOQUEADA"): Promise<Id> {
  const id = novoId();
  await prisma.$executeRaw`INSERT INTO acesso.conta_portal (id, "contaId", email, "idExterno", estado, "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, ${contaId}::uuid, ${`${id.slice(0, 8)}@exemplo.test`}, ${`ext-${id}`}, ${estado}::"acesso"."EstadoContaPortal", ${INSTANTE}, ${INSTANTE})`;
  return id;
}

function montar() {
  const relogio = new RelogioFixo(INSTANTE);
  const email = new EmailFalso();
  const composicao = criarComposicaoAvisosParceiro(prisma, { urlPortal: URL_PORTAL, email, relogio, registro: pino({ level: "silent" }) });
  return { ...composicao, email, relogio };
}

const evento = (contaId: Id, chave: "LEAD_NOVO" | "LEAD_ENTREGUE", leadId: Id) => ({ eventoId: novoId(), contaId, chave, leadId });

describe("notificacoes.avisos_parceiro_integracao", () => {
  beforeEach(async () => {
    await limparPortal(prisma);
    await limparAvisosParceiro();
    base = await semearBasePortal(prisma);
    await new SemearModelos({ modelos: new RepositorioModelosPrisma(prisma), relogio: new RelogioFixo(INSTANTE) }).executar();
  });

  it("entrega_repetida_nao_duplica_aviso_nem_email_no_banco", async () => {
    const m = montar();
    await contaPortalNoBanco(base.contaA, "ATIVA");
    const ev = evento(base.contaA, "LEAD_ENTREGUE", novoId());

    await m.avisosAoParceiro.enviar(ev, ["PORTAL", "EMAIL"]);
    await m.avisosAoParceiro.enviar(ev, ["PORTAL", "EMAIL"]);

    expect(await prisma.avisoPortal.count({ where: { eventoId: ev.eventoId } })).toBe(1);
    expect(await prisma.envioEmail.count({ where: { eventoId: ev.eventoId } })).toBe(1);
    expect((await prisma.envioEmail.findFirst({ where: { eventoId: ev.eventoId } }))?.estado).toBe("ENVIADO");
    expect(m.email.enviados).toHaveLength(1);
  });

  it("conta_bloqueada_no_banco_nao_recebe_aviso", async () => {
    const m = montar();
    await contaPortalNoBanco(base.contaB, "BLOQUEADA");

    await m.avisosAoParceiro.enviar(evento(base.contaB, "LEAD_ENTREGUE", novoId()), ["PORTAL", "EMAIL"]);

    expect(await prisma.avisoPortal.count()).toBe(0);
    expect(await prisma.envioEmail.count()).toBe(0);
    expect(m.email.enviados).toHaveLength(0);
  });

  it("get_avisos_nivel1_nao_devolve_lead_id_e_nivel2_devolve", async () => {
    const m = montar();
    const portalC = await contaPortalNoBanco(base.contaC, "ATIVA");
    const portalA = await contaPortalNoBanco(base.contaA, "ATIVA");
    const leadId = novoId();
    await m.avisosAoParceiro.enviar(evento(base.contaC, "LEAD_ENTREGUE", leadId), ["PORTAL"]);
    await m.avisosAoParceiro.enviar(evento(base.contaA, "LEAD_ENTREGUE", leadId), ["PORTAL"]);

    const app = express();
    app.use((_req, res, next) => {
      const nivel = _req.headers["x-teste-nivel"] === "1" ? "1_AGREGADO" : "2_LISTA";
      res.locals["sessaoPortal"] = {
        contaPortalId: _req.headers["x-teste-conta-portal"],
        contaId: _req.headers["x-teste-nivel"] === "1" ? base.contaC : base.contaA,
        nivel,
      };
      next();
    });
    app.use(express.json());
    app.use("/api/portal/v1", criarRotasParceiros({} as ConsultasPortal, {} as Portal, m.avisosDoPortal));
    app.use(naoEncontrado);
    app.use(tratarErros({ ambiente: "test" }, pino({ level: "silent" })));

    const nivel1 = await request(app).get("/api/portal/v1/avisos").set({ "x-teste-nivel": "1", "x-teste-conta-portal": portalC });
    expect(nivel1.status).toBe(200);
    expect(nivel1.body.itens).toHaveLength(1);
    expect(nivel1.body.itens[0]).not.toHaveProperty("leadId");
    expect(JSON.stringify(nivel1.body)).not.toContain(leadId);

    const nivel2 = await request(app).get("/api/portal/v1/avisos").set({ "x-teste-conta-portal": portalA });
    expect(nivel2.status).toBe(200);
    expect(nivel2.body.itens[0]).toHaveProperty("leadId", leadId);

    // Aviso de outra conta responde NAO_ENCONTRADO, igual a um id inexistente.
    const idDoOutro = nivel1.body.itens[0].id as string;
    const deOutro = await request(app).post(`/api/portal/v1/avisos/${idDoOutro}/lido`).set({ "x-teste-conta-portal": portalA });
    const inexistente = await request(app).post(`/api/portal/v1/avisos/${novoId()}/lido`).set({ "x-teste-conta-portal": portalA });
    expect(deOutro.status).toBe(404);
    expect(deOutro.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(inexistente.body.erro.codigo).toBe("NAO_ENCONTRADO");
  });
});

// Revisão final (item 4): o índice único de `modelo_mensagem` tem que valer também com `nivel` nulo
// (`NULLS NOT DISTINCT`, migration `notificacoes_modelo_unico_nulos`). Antes, nulos não colidiam.
describe("notificacoes.modelo_mensagem", () => {
  it("modelo_sem_nivel_duplicado_falha", async () => {
    await limparAvisosParceiro();
    const chave = `chave_teste_${novoId().slice(0, 8)}`;
    const inserir = () =>
      prisma.$executeRaw`INSERT INTO notificacoes.modelo_mensagem (id, chave, versao, canal, nivel, assunto, corpo, "criadoEm")
        VALUES (${novoId()}::uuid, ${chave}, 1, 'EMAIL'::"notificacoes"."CanalAviso", NULL, '[PENDENTE]', '[PENDENTE]', ${INSTANTE})`;
    await inserir();
    await expect(inserir()).rejects.toThrow();
  });
});
