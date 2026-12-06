import request from "supertest";
import { describe, expect, it } from "vitest";
import { lerConfigApi } from "../../src/http/config.js";
import { IdentidadeClerk } from "../../src/modules/acesso/index.js";
import { criarAmbienteHttp, ORIGEM_PERMITIDA } from "./ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("http.autenticacao", () => {
  it("sem_token_401_SEM_SESSAO", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get("/api/crm/v1/eu");
    expect(r.status).toBe(401);
    expect(r.body.erro.codigo).toBe("SEM_SESSAO");
    expect(r.body.erro.requestId).toMatch(UUID);
  });

  it("token_invalido_401", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get("/api/crm/v1/eu").set(auth("lixo"));
    expect(r.status).toBe(401);
    expect(r.body.erro.codigo).toBe("SEM_SESSAO");
    // Só Bearer: cookie não autentica.
    const c = await request(app).get("/api/crm/v1/eu").set("Cookie", "__session=lixo");
    expect(c.status).toBe(401);
  });

  /** App com o adaptador real do Clerk, cuja verificação do JWT lança `erro`. */
  const comClerkQueLanca = (erro: Error) =>
    criarAmbienteHttp({
      identidade: new IdentidadeClerk({
        cliente: { users: { getUser: async () => ({ primaryEmailAddressId: null, emailAddresses: [] }) } } as never,
        chaveSecreta: "sk_test_falsa",
        origensPermitidas: [ORIGEM_PERMITIDA],
        verificar: async () => {
          throw erro;
        },
      }),
    });

  it("clerk_fora_do_ar_503_INDISPONIVEL", async () => {
    const semRede = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }),
    });
    const { app } = await comClerkQueLanca(semRede);
    const r = await request(app).get("/api/crm/v1/eu").set(auth("tok"));
    expect(r.status).toBe(503);
    expect(r.body.erro.codigo).toBe("INDISPONIVEL");
  });

  it("token_expirado_no_clerk_401_SEM_SESSAO", async () => {
    const expirado = Object.assign(new Error("JWT is expired"), {
      name: "TokenVerificationError",
      reason: "token-expired",
    });
    const { app } = await comClerkQueLanca(expirado);
    const r = await request(app).get("/api/crm/v1/eu").set(auth("tok"));
    expect(r.status).toBe(401);
    expect(r.body.erro.codigo).toBe("SEM_SESSAO");
  });

  it("eu_devolve_perfil_e_capacidades", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    const u = await entrar("ATENDENTE", "t1");
    const r = await request(app).get("/api/crm/v1/eu").set(auth("t1"));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      id: u.id,
      nome: u.nome,
      perfil: "ATENDENTE",
      capacidades: ["leads.ver", "leads.trabalhar"],
    });
  });

  it("desativado_perde_acesso_na_proxima_requisicao", async () => {
    const { app, entrar, mundo } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const alvo = await entrar("ATENDENTE", "alvo");
    expect((await request(app).get("/api/crm/v1/eu").set(auth("alvo"))).status).toBe(200);
    const d = await request(app).post(`/api/crm/v1/usuarios/${alvo.id}/desativar`).set(auth("ceo"));
    expect(d.status).toBe(200);
    // O token do Clerk continua válido (IdentidadeDeTeste ainda o aceita), mas o CRM nega.
    const r = await request(app).get("/api/crm/v1/eu").set(auth("alvo"));
    expect(r.status).toBe(403);
    expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
    expect(mundo.identidade.chamadas).toEqual([]); // efeito externo só pelo outbox
  });

  it("token_valido_sem_usuario_ativo_no_crm_403_SEM_PERMISSAO", async () => {
    const { app, mundo } = await criarAmbienteHttp();
    mundo.identidade.aceitarToken("orfao", { idExterno: "user_sem_cadastro", emailVerificado: "ninguem@exemplo.test" });
    mundo.identidade.aceitarToken("sem-email", { idExterno: "user_outro", emailVerificado: null });
    for (const t of ["orfao", "sem-email"]) {
      const r = await request(app).get("/api/crm/v1/eu").set(auth(t));
      expect(r.status).toBe(403);
      expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
    }
  });

  it("query_desconhecida_rejeitada_em_eu_e_desativar", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    const u = await entrar("CEO", "ceo");
    const a = await request(app).get("/api/crm/v1/eu?admin=1").set(auth("ceo"));
    expect(a.status).toBe(400);
    expect(a.body.erro.codigo).toBe("VALIDACAO");
    const b = await request(app).post(`/api/crm/v1/usuarios/${u.id}/desativar?forcar=1`).set(auth("ceo"));
    expect(b.status).toBe(400);
  });

  it("papel_do_cliente_ignorado", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("ATENDENTE", "atendente");
    const r = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("atendente"))
      .set("x-perfil", "CEO")
      .send({ email: "novo@exemplo.test", nome: "Novo", perfil: "CEO" });
    expect(r.status).toBe(403);
    expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
  });
});

describe("http.rotas_de_usuarios", () => {
  it("ceo_convida_altera_perfil_e_lista", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const c = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo"))
      .send({ email: "Novo@Exemplo.test", nome: "Novo", perfil: "ATENDENTE" });
    expect(c.status).toBe(201);
    expect(c.body).toMatchObject({ email: "novo@exemplo.test", estado: "CONVIDADO", perfil: "ATENDENTE" });
    const p = await request(app)
      .patch(`/api/crm/v1/usuarios/${c.body.id}/perfil`)
      .set(auth("ceo"))
      .send({ perfil: "GESTOR_AFILIADOS" });
    expect(p.status).toBe(200);
    expect(p.body.perfil).toBe("GESTOR_AFILIADOS");
    const l = await request(app).get("/api/crm/v1/usuarios?limite=1").set(auth("ceo"));
    expect(l.status).toBe(200);
    expect(l.body.itens).toHaveLength(1);
    expect(l.body.total).toBe(2);
    expect(l.body.limite).toBe(1);
  });

  it("convite_com_corpo_invalido_400_nomeia_o_campo", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const r = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo"))
      .send({ email: "a@b.test", nome: "N", perfil: "SUPERMAN" });
    expect(r.status).toBe(400);
    expect(r.body.erro.codigo).toBe("VALIDACAO");
    expect(r.body.erro.detalhes).toEqual({ campo: "perfil" });
    expect(JSON.stringify(r.body)).not.toContain("SUPERMAN");
  });

  it("convite_duplicado_409_e_atendente_nao_lista_403", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    await entrar("ATENDENTE", "at");
    const corpo = { email: "dup@exemplo.test", nome: "D", perfil: "ATENDENTE" };
    await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpo);
    const d = await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpo);
    expect(d.status).toBe(409);
    expect((await request(app).get("/api/crm/v1/usuarios").set(auth("at"))).status).toBe(403);
  });

  it("id_inexistente_404_e_id_malformado_400", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const n = await request(app)
      .post("/api/crm/v1/usuarios/3f2b8a9e-6c1d-4a0e-9d44-5b2f7c1e8a10/desativar")
      .set(auth("ceo"));
    expect(n.status).toBe(404);
    const m = await request(app).post("/api/crm/v1/usuarios/nao-uuid/desativar").set(auth("ceo"));
    expect(m.status).toBe(400);
  });

  it("ceo_vincula_contas_ao_gestor_de_parceiro", async () => {
    const { app, entrar, mundo, catalogo } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const gestor = await mundo.semear({ perfil: "GESTOR_PARCEIRO" });
    const conta = await catalogo.contas.criar(catalogo.ceo, { tipo: "PARCEIRO", nome: "Conta Exemplo", requestId: "r" });
    if (!conta.ok) throw new Error("conta");
    const r = await request(app)
      .patch(`/api/crm/v1/usuarios/${gestor.id}/contas`)
      .set(auth("ceo"))
      .send({ contas: [conta.valor.id] });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: gestor.id, perfil: "GESTOR_PARCEIRO", contas: [conta.valor.id] });

    const inexistente = await request(app)
      .patch(`/api/crm/v1/usuarios/${gestor.id}/contas`)
      .set(auth("ceo"))
      .send({ contas: ["3f2b8a9e-6c1d-4a0e-9d44-5b2f7c1e8a10"] });
    expect(inexistente.status).toBe(400);
    expect(inexistente.body.erro.detalhes).toEqual({ campo: "contas" });
    const extra = await request(app)
      .patch(`/api/crm/v1/usuarios/${gestor.id}/contas`)
      .set(auth("ceo"))
      .send({ contas: [], perfil: "CEO" });
    expect(extra.status).toBe(400);
  });

  it("conta_interna_na_carteira_400_nos_tres_caminhos_http", async () => {
    const { app, entrar, mundo, catalogo } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const gestor = await mundo.semear({ perfil: "GESTOR_PARCEIRO" });
    const atendente = await mundo.semear({ perfil: "ATENDENTE" });
    const interna = await catalogo.contas.criar(catalogo.ceo, { tipo: "INTERNA", nome: "Conta Interna Exemplo", requestId: "r" });
    if (!interna.ok) throw new Error("conta");
    const contas = [interna.valor.id];

    const convite = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo"))
      .send({ email: "gp-interna@exemplo.test", nome: "G", perfil: "GESTOR_PARCEIRO", contas });
    const perfil = await request(app)
      .patch(`/api/crm/v1/usuarios/${atendente.id}/perfil`)
      .set(auth("ceo"))
      .send({ perfil: "GESTOR_PARCEIRO", contas });
    const carteira = await request(app).patch(`/api/crm/v1/usuarios/${gestor.id}/contas`).set(auth("ceo")).send({ contas });
    for (const r of [convite, perfil, carteira]) {
      expect(r.status).toBe(400);
      expect(r.body.erro.detalhes).toEqual({ campo: "contas" });
      expect(r.body.erro.mensagem).toMatch(/parceiro/i);
    }
  });

  it("vincular_contas_so_ceo_e_so_gestor_de_parceiro", async () => {
    const { app, entrar, mundo } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const gestor = await entrar("GESTOR_PARCEIRO", "gp");
    const atendente = await mundo.semear({ perfil: "ATENDENTE" });
    const negado = await request(app).patch(`/api/crm/v1/usuarios/${gestor.id}/contas`).set(auth("gp")).send({ contas: [] });
    expect(negado.status).toBe(403);
    const conflito = await request(app)
      .patch(`/api/crm/v1/usuarios/${atendente.id}/contas`)
      .set(auth("ceo"))
      .send({ contas: [] });
    expect(conflito.status).toBe(409);
  });

  it("query_com_parametro_repetido_rejeitada", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const r = await request(app).get("/api/crm/v1/usuarios?limite=1&limite=2").set(auth("ceo"));
    expect(r.status).toBe(400);
    expect(r.body.erro.codigo).toBe("VALIDACAO");
    const g = await request(app).get("/api/crm/v1/usuarios?limite=51").set(auth("ceo"));
    expect(g.status).toBe(400);
  });
});

describe("http.fronteira", () => {
  it("json_malformado_400_sem_stack", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const r = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo"))
      .set("Content-Type", "application/json")
      .send('{"email": ');
    expect(r.status).toBe(400);
    expect(r.body.erro.codigo).toBe("VALIDACAO");
    expect(JSON.stringify(r.body)).not.toMatch(/stack|at .*\(|node_modules|SyntaxError/);
  });

  it("corpo_acima_do_limite_413", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const r = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo"))
      .send({ nome: "x".repeat(120 * 1024) });
    expect(r.status).toBe(413);
    expect(r.body.erro.codigo).toBe("LIMITE");
    expect(JSON.stringify(r.body)).not.toMatch(/stack|node_modules/);
  });

  it("cors_origem_desconhecida_sem_allow_origin", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get("/api/saude").set("Origin", "https://malvado.test");
    expect(r.headers["access-control-allow-origin"]).toBeUndefined();
    const p = await request(app)
      .options("/api/crm/v1/eu")
      .set("Origin", "https://malvado.test")
      .set("Access-Control-Request-Method", "GET");
    expect(p.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("cors_origem_permitida_ok", async () => {
    const { app } = await criarAmbienteHttp();
    const p = await request(app)
      .options("/api/crm/v1/eu")
      .set("Origin", ORIGEM_PERMITIDA)
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization");
    expect(p.status).toBe(204);
    expect(p.headers["access-control-allow-origin"]).toBe(ORIGEM_PERMITIDA);
    expect(p.headers["access-control-allow-headers"]).toMatch(/authorization/i);
    expect(p.headers["access-control-allow-credentials"]).toBeUndefined();
    const g = await request(app).get("/api/saude").set("Origin", ORIGEM_PERMITIDA);
    expect(g.headers["access-control-allow-origin"]).toBe(ORIGEM_PERMITIDA);
    expect(g.headers["vary"]).toMatch(/Origin/i);
  });

  it("cors_crm_permite_put_e_delete", async () => {
    const { app } = await criarAmbienteHttp();
    const p = await request(app)
      .options("/api/crm/v1/atendimento/filas/x/prazo")
      .set("Origin", ORIGEM_PERMITIDA)
      .set("Access-Control-Request-Method", "PUT");
    expect(p.status).toBe(204);
    const metodos = String(p.headers["access-control-allow-methods"]).split(/,\s*/);
    expect(metodos).toEqual(expect.arrayContaining(["GET", "POST", "PATCH", "PUT", "DELETE"]));
  });

  it("rota_inexistente_404_no_envelope", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get("/api/nada");
    expect(r.status).toBe(404);
    expect(r.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(r.body.erro.requestId).toMatch(UUID);
  });

  it("sem_x_powered_by_e_com_headers_helmet", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get("/api/saude");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    expect(r.headers["x-powered-by"]).toBeUndefined();
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    const csp = r.headers["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("erro_interno_vira_500_INTERNO_com_requestId_sem_stack", async () => {
    const { app, entrar } = await criarAmbienteHttp({
      casosDeUso: {
        listarUsuarios: {
          executar: async () => {
            throw new Error("segredo-interno");
          },
        } as never,
      },
    });
    await entrar("CEO", "ceo");
    const r = await request(app).get("/api/crm/v1/usuarios").set(auth("ceo"));
    expect(r.status).toBe(500);
    expect(r.body.erro.codigo).toBe("INTERNO");
    expect(r.body.erro.requestId).toBe(r.headers["x-request-id"]);
    expect(JSON.stringify(r.body)).not.toMatch(/segredo-interno|stack|node_modules/);
  });

  it("sem_NODE_ENV_500_nao_vaza_stack_e_so_development_mostra", async () => {
    const quebrado = {
      listarUsuarios: {
        executar: async () => {
          throw new Error("segredo-interno");
        },
      } as never,
    };
    const padrao = lerConfigApi({});
    expect(padrao.ambiente).not.toBe("development");
    const prod = await criarAmbienteHttp({ config: padrao, casosDeUso: quebrado });
    await prod.entrar("CEO", "ceo");
    const r = await request(prod.app).get("/api/crm/v1/usuarios").set(auth("ceo"));
    expect(r.status).toBe(500);
    expect(r.body.erro.stack).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toMatch(/segredo-interno|node_modules/);
    const dev = await criarAmbienteHttp({ config: { ambiente: "development" }, casosDeUso: quebrado });
    await dev.entrar("CEO", "ceo");
    const d = await request(dev.app).get("/api/crm/v1/usuarios").set(auth("ceo"));
    expect(typeof d.body.erro.stack).toBe("string");
  });

  it("request_id_invalido_do_cliente_substituido", async () => {
    const { app } = await criarAmbienteHttp();
    const ruim = await request(app).get("/api/saude").set("X-Request-Id", "../../etc/passwd");
    expect(ruim.headers["x-request-id"]).toMatch(UUID);
    const bom = "3f2b8a9e-6c1d-4a0e-9d44-5b2f7c1e8a10";
    const ok = await request(app).get("/api/saude").set("X-Request-Id", bom);
    expect(ok.headers["x-request-id"]).toBe(bom);
  });

  it("rate_limit_429_LIMITE_so_nas_rotas_crm", async () => {
    const { app } = await criarAmbienteHttp({ config: { limiteRequisicoes: 2 } });
    await request(app).get("/api/crm/v1/eu");
    await request(app).get("/api/crm/v1/eu");
    const r = await request(app).get("/api/crm/v1/eu");
    expect(r.status).toBe(429);
    expect(r.body.erro.codigo).toBe("LIMITE");
    expect((await request(app).get("/api/saude")).status).toBe(200);
  });
});

describe("http.logs", () => {
  it("log_nao_contem_email_nem_authorization", async () => {
    const { app, entrar, linhasDeLog } = await criarAmbienteHttp();
    await entrar("CEO", "ceo-token-secreto");
    const r = await request(app)
      .post("/api/crm/v1/usuarios/convites")
      .set(auth("ceo-token-secreto"))
      .set("Cookie", "__session=cookie-secreto")
      .send({ email: "pessoa.privada@exemplo.test", nome: "Pessoa Privada", perfil: "ATENDENTE" });
    expect(r.status).toBe(201);
    const tudo = linhasDeLog.join("\n");
    expect(tudo.length).toBeGreaterThan(0);
    expect(tudo).not.toContain("pessoa.privada");
    expect(tudo).not.toContain("Pessoa Privada");
    expect(tudo).not.toContain("Bearer");
    expect(tudo).not.toContain("ceo-token-secreto");
    expect(tudo).not.toContain("cookie-secreto");
    expect(tudo).toContain("requestId");
  });

  it("log_nao_contem_caminho_cru_com_email_em_404_nem_em_401", async () => {
    const { app, entrar, linhasDeLog } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    await request(app).get("/api/crm/v1/usuarios/alguem@privado.test/x?q=segredo-na-query").set(auth("ceo"));
    await request(app).get("/api/nada/outra.pessoa@privado.test");
    await request(app).get("/api/crm/v1/usuarios/terceiro@privado.test");
    const tudo = linhasDeLog.join("\n");
    expect(tudo).not.toContain("privado.test");
    expect(tudo).not.toContain("segredo-na-query");
    expect(tudo).toContain("rota-desconhecida");
    // Rota casada aparece como modelo, nunca com o valor do parâmetro.
    const u = (await entrar("ATENDENTE", "at")).id;
    await request(app).post(`/api/crm/v1/usuarios/${u}/desativar`).set(auth("at"));
    const depois = linhasDeLog.join("\n");
    expect(depois).toContain("/api/crm/v1/usuarios/:id/desativar");
    expect(depois).not.toContain(u);
  });
});
