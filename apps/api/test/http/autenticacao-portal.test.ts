import request from "supertest";
import { describe, expect, it } from "vitest";
import { IdentidadeClerk } from "../../src/modules/acesso/index.js";
import { criarAmbienteHttp, ORIGEM_PERMITIDA } from "./ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const ORIGEM_PORTAL = "https://portal.exemplo.test";
const EMAIL = "contato@exemplo.test";

describe("http.autenticacao_portal", () => {
  it("sessao_portal_nao_acessa_rotas_do_crm", async () => {
    const { app, portal } = await criarAmbienteHttp();
    await portal.entrar({ nivel: "1_AGREGADO", token: "tok-portal", email: EMAIL });
    const ok = await request(app).get("/api/portal/v1/sessao").set(auth("tok-portal"));
    expect(ok.status).toBe(200);

    const eu = await request(app).get("/api/crm/v1/eu").set(auth("tok-portal"));
    expect(eu.status).toBe(401);
    expect(eu.body.erro.codigo).toBe("SEM_SESSAO");
    const contas = await request(app).get("/api/crm/v1/contas-portal").set(auth("tok-portal"));
    expect(contas.status).toBe(401);
    expect(contas.body.erro.codigo).toBe("SEM_SESSAO");
  });

  it("sessao_crm_nao_acessa_rotas_do_portal", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "tok-crm");
    expect((await request(app).get("/api/crm/v1/eu").set(auth("tok-crm"))).status).toBe(200);
    const r = await request(app).get("/api/portal/v1/sessao").set(auth("tok-crm"));
    expect(r.status).toBe(401);
    expect(r.body.erro.codigo).toBe("SEM_SESSAO");
  });

  it("nivel_vem_do_crm_nao_do_token", async () => {
    // O token traz `contaId` e `nivel` de outra conta: a API ignora e responde o que está no catálogo.
    const cliente = {
      users: {
        getUser: async () => ({
          primaryEmailAddressId: "e1",
          emailAddresses: [{ id: "e1", emailAddress: EMAIL, verification: { status: "verified" } }],
        }),
      },
    };
    const identidadePortal = new IdentidadeClerk({
      cliente: cliente as never,
      chaveSecreta: "sk_portal_falsa",
      origensPermitidas: [ORIGEM_PORTAL],
      verificar: async () => ({ sub: "user_portal_1", exp: 1_796_400_000, nivel: "3_STATUS", contaId: "outra" }) as never,
    });
    const { app, portal } = await criarAmbienteHttp({ portal: { identidade: identidadePortal } });
    const conta = portal.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO", nome: "Empresa Teste" });
    await portal.semearContaAtiva({ contaId: conta.id, idExterno: "user_portal_1", email: EMAIL });

    const primeira = await request(app).get("/api/portal/v1/sessao").set(auth("tok-qualquer"));
    expect(primeira.status).toBe(200);
    expect(primeira.body).toEqual({ contaId: conta.id, nomeConta: "Empresa Teste", nivel: "1_AGREGADO" });

    portal.contas.alterarNivel(conta.id, "2_LISTA");
    const segunda = await request(app).get("/api/portal/v1/sessao").set(auth("tok-qualquer"));
    expect(segunda.body).toEqual({ contaId: conta.id, nomeConta: "Empresa Teste", nivel: "2_LISTA" });
  });

  it("conta_bloqueada_no_meio_da_sessao_recebe_403_na_proxima_requisicao", async () => {
    const { app, portal, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const conta = portal.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await portal.entrarNaConta({ contaId: conta.id, token: "tok-portal", email: EMAIL });
    expect((await request(app).get("/api/portal/v1/sessao").set(auth("tok-portal"))).status).toBe(200);

    const bloqueio = await request(app).post(`/api/crm/v1/contas-portal/${conta.id}/bloquear`).set(auth("ceo"));
    expect(bloqueio.status).toBe(200);
    const depois = await request(app).get("/api/portal/v1/sessao").set(auth("tok-portal"));
    expect(depois.status).toBe(403);
    expect(depois.body.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("portal_sem_chave_responde_indisponivel", async () => {
    const { app } = await criarAmbienteHttp({ portal: false });
    const p = await request(app).get("/api/portal/v1/sessao").set(auth("qualquer"));
    expect(p.status).toBe(503);
    expect(p.body.erro.codigo).toBe("INDISPONIVEL");
    const s = await request(app).get("/api/crm/v1/saude");
    expect(s.status).toBe(200);
  });

  it("portal_nao_aceita_origem_do_crm_no_cors", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).options("/api/portal/v1/sessao").set("Origin", ORIGEM_PERMITIDA);
    expect(r.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
