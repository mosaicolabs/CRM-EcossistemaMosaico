import { createHmac } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { novoId } from "@mosaico-crm/kernel";
import { TOKEN_ANTIROBO_DE_TESTE, VERSAO_ACEITE_PENDENTE } from "@mosaico-crm/contracts";
import { ContadorDeLimiteEmMemoria } from "../../src/modules/captacao/testes/index.js";
import type { ConfigApi } from "../../src/http/config.js";
import { criarAmbienteHttp, ORIGEM_PERMITIDA, ORIGEM_PUBLICA } from "../http/ajudantes-http.js";
import { criarMundoCaptacao, dadosAfiliadoExemplo, dadosEmpresaExemplo, valorDeChave } from "./mundo.js";

const ROTA = "/api/publico/v1/leads";

async function preparar(config: Partial<ConfigApi> = {}) {
  const m = await criarMundoCaptacao();
  const contador = new ContadorDeLimiteEmMemoria();
  const http = await criarAmbienteHttp({
    config,
    captacao: { receberLead: m.receberLead, contador, relogio: m.atendimento.relogio },
  });
  return { m, http, app: http.app, contador };
}

function corpo(chaveFormulario: string, dados: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    chaveFormulario,
    idempotencia: novoId(),
    dados,
    aceite: { versao: VERSAO_ACEITE_PENDENTE },
    antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE },
    ...extra,
  };
}

/** Corpo e status sem o requestId (que muda a cada requisição). */
const semRequestId = (r: request.Response) => ({
  status: r.status,
  corpo: { erro: { ...(r.body as { erro: Record<string, unknown> }).erro, requestId: "x" } },
});

describe("captacao.rotas-publicas", () => {
  it("balde_do_ip_e_hmac_com_o_segredo_e_nao_guarda_o_ip_em_claro", async () => {
    const segredo = "segredo-de-teste-para-o-balde-do-limite";
    const { m, app, contador } = await preparar({ limiteSegredo: segredo, trustProxy: ["loopback"] });
    const { valor } = await m.chaveAtiva("EMPRESA");
    await request(app).post(ROTA).set("X-Forwarded-For", "203.0.113.7").send(corpo(valor, dadosEmpresaExemplo()));
    const esperado = createHmac("sha256", segredo).update("ip:203.0.113.7").digest("hex");
    expect([...contador.baldes.keys()]).toContain(esperado);
    // Sem o segredo o hash não é reproduzível: SHA-256 puro não aparece.
    const semSegredo = (await import("node:crypto")).createHash("sha256").update("ip:203.0.113.7").digest("hex");
    expect([...contador.baldes.keys()]).not.toContain(semSegredo);
    for (const chave of contador.baldes.keys()) expect(chave).not.toContain("203.0.113.7");
  });

  it("resposta_igual_para_contato_novo_ou_existente", async () => {
    const { m, app } = await preparar();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const novo = await request(app).post(ROTA).send(corpo(valor, dadosEmpresaExemplo()));
    const existente = await request(app).post(ROTA).send(corpo(valor, dadosEmpresaExemplo()));
    expect(novo.status).toBe(201);
    expect(existente.status).toBe(201);
    expect(Object.keys(novo.body as object)).toEqual(["protocolo"]);
    expect(Object.keys(existente.body as object)).toEqual(["protocolo"]);
    const formato = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
    expect((novo.body as { protocolo: string }).protocolo).toMatch(formato);
    expect((existente.body as { protocolo: string }).protocolo).toMatch(formato);
    // O protocolo não é o id do lead.
    expect(JSON.stringify([novo.body, existente.body])).not.toContain(m.atendimento.entradasRepo.contatos[0]!.leadId);
    expect(Object.keys(novo.headers).sort()).toEqual(Object.keys(existente.headers).sort());
  });

  it("chave_invalida_ou_inativa_rejeitada", async () => {
    const { m, app } = await preparar();
    const { chave } = await m.chaveAtiva("EMPRESA");
    const inativa = valorDeChave();
    m.chaves.adicionar(inativa, chave, false);
    const rInativa = await request(app).post(ROTA).send(corpo(inativa, dadosEmpresaExemplo()));
    const rInexistente = await request(app).post(ROTA).send(corpo(valorDeChave(), dadosEmpresaExemplo()));
    expect(rInativa.status).toBe(400);
    expect((rInativa.body as { erro: { codigo: string } }).erro.codigo).toBe("CHAVE_INVALIDA");
    expect(semRequestId(rInexistente)).toEqual(semRequestId(rInativa));
  });

  it("antirobo_reprovado_rejeitado", async () => {
    const { m, app } = await preparar();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const r = await request(app)
      .post(ROTA)
      .send(corpo(valor, dadosEmpresaExemplo(), { antiRobo: { token: "token-qualquer" } }));
    expect(r.status).toBe(400);
    expect((r.body as { erro: unknown }).erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "antiRobo" } });
    expect(m.repo.recibos).toHaveLength(0);
  });

  it("limite_excedido_retorna_codigo_LIMITE", async () => {
    const { m, app } = await preparar({ publico: { limitePorIp: 2, limitePorChave: 100, janelaMs: 60_000 } });
    const { valor } = await m.chaveAtiva("EMPRESA");
    for (let i = 0; i < 2; i += 1) {
      expect((await request(app).post(ROTA).send(corpo(valor, dadosEmpresaExemplo()))).status).toBe(201);
    }
    const r = await request(app).post(ROTA).send(corpo(valor, dadosEmpresaExemplo()));
    expect(r.status).toBe(429);
    expect((r.body as { erro: { codigo: string } }).erro.codigo).toBe("LIMITE");
    expect(Number(r.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("limite_por_chave_de_formulario", async () => {
    const { m, app } = await preparar({ trustProxy: ["loopback"], publico: { limitePorIp: 100, limitePorChave: 1, janelaMs: 60_000 } });
    const { valor } = await m.chaveAtiva("EMPRESA");
    const a = await request(app).post(ROTA).set("X-Forwarded-For", "198.51.100.1").send(corpo(valor, dadosEmpresaExemplo()));
    const b = await request(app).post(ROTA).set("X-Forwarded-For", "198.51.100.2").send(corpo(valor, dadosEmpresaExemplo()));
    expect(a.status).toBe(201);
    expect(b.status).toBe(429);
  });

  it("antirobo_reprovado_nao_consome_limite_da_chave", async () => {
    const { m, app } = await preparar({ trustProxy: ["loopback"], publico: { limitePorIp: 100, limitePorChave: 1, janelaMs: 60_000 } });
    const { valor } = await m.chaveAtiva("EMPRESA");
    // Quem só tem a chave (pública, no HTML) e não passa no anti-robô não esgota o limite da chave.
    for (let i = 0; i < 5; i += 1) {
      const r = await request(app)
        .post(ROTA)
        .set("X-Forwarded-For", `198.51.100.${10 + i}`)
        .send(corpo(valor, dadosEmpresaExemplo(), { antiRobo: { token: "token-qualquer" } }));
      expect(r.status).toBe(400);
    }
    const legitimo = await request(app).post(ROTA).set("X-Forwarded-For", "198.51.100.99").send(corpo(valor, dadosEmpresaExemplo()));
    expect(legitimo.status).toBe(201);
    const seguinte = await request(app)
      .post(ROTA)
      .set("X-Forwarded-For", "198.51.100.98")
      .send(corpo(valor, dadosEmpresaExemplo({ contato: "outro@exemplo.test" })));
    expect(seguinte.status).toBe(429);
    expect(Number(seguinte.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("limite_por_ip_agrupa_ipv6_por_64", async () => {
    const config = { trustProxy: ["loopback"], publico: { limitePorIp: 1, limitePorChave: 100, janelaMs: 60_000 } };
    const { m, app } = await preparar(config);
    const { valor } = await m.chaveAtiva("EMPRESA");
    const enviar = (ip: string, contato: string) =>
      request(app).post(ROTA).set("X-Forwarded-For", ip).send(corpo(valor, dadosEmpresaExemplo({ contato })));
    // Mesmo /64, endereços diferentes (inclusive forma abreviada): um balde só.
    expect((await enviar("2001:db8:1:2::1", "a@exemplo.test")).status).toBe(201);
    expect((await enviar("2001:db8:1:2:ffff:abcd:1234:5678", "b@exemplo.test")).status).toBe(429);
    // Outro /64: outro balde.
    expect((await enviar("2001:db8:1:3::1", "c@exemplo.test")).status).toBe(201);
  });

  it("limite_por_ip_trata_ipv4_mapeado_como_ipv4", async () => {
    const config = { trustProxy: ["loopback"], publico: { limitePorIp: 1, limitePorChave: 100, janelaMs: 60_000 } };
    const { m, app } = await preparar(config);
    const { valor } = await m.chaveAtiva("EMPRESA");
    const enviar = (ip: string, contato: string) =>
      request(app).post(ROTA).set("X-Forwarded-For", ip).send(corpo(valor, dadosEmpresaExemplo({ contato })));
    expect((await enviar("203.0.113.7", "a@exemplo.test")).status).toBe(201);
    // `::ffff:203.0.113.7` é o mesmo cliente IPv4 (não cai no /64 `::`).
    expect((await enviar("::ffff:203.0.113.7", "b@exemplo.test")).status).toBe(429);
    // Outro IPv4 mapeado: outro balde (IPv4 segue por endereço).
    expect((await enviar("::ffff:203.0.113.8", "c@exemplo.test")).status).toBe(201);
  });

  it("limite_usa_ip_do_forwarded_so_de_proxy_confiavel", async () => {
    const config = (trustProxy: string[]) => ({ trustProxy, publico: { limitePorIp: 1, limitePorChave: 100, janelaMs: 60_000 } });
    // Conexão de loopback (supertest) é proxy confiável: cada X-Forwarded-For é um cliente.
    const confiavel = await preparar(config(["loopback"]));
    const k1 = (await confiavel.m.chaveAtiva("EMPRESA")).valor;
    const c1 = await request(confiavel.app).post(ROTA).set("X-Forwarded-For", "198.51.100.1").send(corpo(k1, dadosEmpresaExemplo()));
    const c2 = await request(confiavel.app).post(ROTA).set("X-Forwarded-For", "198.51.100.2").send(corpo(k1, dadosEmpresaExemplo({ contato: "outro@exemplo.test" })));
    expect([c1.status, c2.status]).toEqual([201, 201]);

    // Conexão que não vem de proxy confiável: o X-Forwarded-For é ignorado (um balde só).
    const naoConfiavel = await preparar(config(["10.9.9.9"]));
    const k2 = (await naoConfiavel.m.chaveAtiva("EMPRESA")).valor;
    const n1 = await request(naoConfiavel.app).post(ROTA).set("X-Forwarded-For", "198.51.100.1").send(corpo(k2, dadosEmpresaExemplo()));
    const n2 = await request(naoConfiavel.app).post(ROTA).set("X-Forwarded-For", "198.51.100.2").send(corpo(k2, dadosEmpresaExemplo()));
    expect([n1.status, n2.status]).toEqual([201, 429]);
  });

  it("cors_publico_recusa_origem_fora_da_lista", async () => {
    const { m, app } = await preparar();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const fora = "https://intruso.exemplo.test";

    const preflightFora = await request(app).options(ROTA).set("Origin", fora).set("Access-Control-Request-Method", "POST");
    expect(preflightFora.status).toBe(204);
    expect(preflightFora.headers["access-control-allow-origin"]).toBeUndefined();
    const postFora = await request(app).post(ROTA).set("Origin", fora).send(corpo(valor, dadosEmpresaExemplo()));
    expect(postFora.status).toBe(403);
    expect(postFora.headers["access-control-allow-origin"]).toBeUndefined();
    // A origem do CRM interno também não vale na porta pública.
    const postCrm = await request(app).post(ROTA).set("Origin", ORIGEM_PERMITIDA).send(corpo(valor, dadosEmpresaExemplo()));
    expect(postCrm.status).toBe(403);
    expect(m.repo.recibos).toHaveLength(0);

    const preflight = await request(app).options(ROTA).set("Origin", ORIGEM_PUBLICA).set("Access-Control-Request-Method", "POST");
    expect(preflight.headers["access-control-allow-origin"]).toBe(ORIGEM_PUBLICA);
    expect(preflight.headers["access-control-allow-methods"]).toBe("POST, OPTIONS");
    expect(preflight.headers["access-control-allow-headers"]).toBe("Content-Type");
    expect(preflight.headers["access-control-allow-credentials"]).toBeUndefined();
    const ok = await request(app).post(ROTA).set("Origin", ORIGEM_PUBLICA).send(corpo(valor, dadosEmpresaExemplo()));
    expect(ok.status).toBe(201);
    expect(ok.headers["access-control-allow-origin"]).toBe(ORIGEM_PUBLICA);
  });

  it("porta_publica_nao_loga_dados_pessoais", async () => {
    const { m, http, app } = await preparar();
    const afiliado = (await m.chaveAtiva("AFILIADO")).valor;
    const empresa = (await m.chaveAtiva("EMPRESA")).valor;
    const marcas = {
      nome: "Nomemarcado Sobrenomemarcado",
      email: "marcado.pessoal@exemplo.test",
      whatsapp: "(24) 98765-4321",
      objetivo: "Objetivomarcado com texto livre",
    };
    // Sucesso, reenvio, erro de validação (eco proibido), chave inválida e corpo malformado.
    await request(app).post(ROTA).send(corpo(afiliado, dadosAfiliadoExemplo({ nome: marcas.nome, email: marcas.email, whatsapp: marcas.whatsapp })));
    await request(app).post(ROTA).send(corpo(afiliado, dadosAfiliadoExemplo({ nome: marcas.nome, email: marcas.email, whatsapp: marcas.whatsapp })));
    const invalido = await request(app)
      .post(ROTA)
      .send(corpo(empresa, dadosEmpresaExemplo({ nome: marcas.nome, contato: marcas.email, objetivo: "curto" })));
    await request(app).post(ROTA).send(corpo(valorDeChave(), dadosEmpresaExemplo({ nome: marcas.nome, objetivo: marcas.objetivo })));
    await request(app).post(ROTA).set("Content-Type", "application/json").send(`{"dados":{"nome":"${marcas.nome}"`);
    // Falha interna no meio da transação: o log do erro também não leva dados.
    m.repo.falharEm = "salvarRecibo";
    const interno = await request(app).post(ROTA).send(corpo(empresa, dadosEmpresaExemplo({ nome: marcas.nome, contato: "(24) 91111-2222", objetivo: marcas.objetivo })));
    expect(interno.status).toBe(500);

    expect(invalido.status).toBe(400);
    expect(JSON.stringify(invalido.body)).not.toContain(marcas.nome);
    const log = http.linhasDeLog.join("\n");
    expect(log.length).toBeGreaterThan(0);
    expect(log).toContain("/api/publico/v1/leads");
    for (const valor of [...Object.values(marcas), "98765", "91111", "marcado"]) {
      expect(log, `log contém ${valor}`).not.toContain(valor);
    }
    expect(log).not.toContain(afiliado);
  });

  it("corpo_estrito_e_pequeno", async () => {
    const { m, app } = await preparar();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const extra = await request(app).post(ROTA).send({ ...corpo(valor, dadosEmpresaExemplo()), papel: "CEO" });
    expect(extra.status).toBe(400);
    const grande = await request(app)
      .post(ROTA)
      .send(corpo(valor, dadosEmpresaExemplo({ objetivo: "x".repeat(20_000) })));
    expect(grande.status).toBe(413);
    expect((grande.body as { erro: { codigo: string } }).erro.codigo).toBe("LIMITE");
    const semIdem = await request(app).post(ROTA).send({ ...corpo(valor, dadosEmpresaExemplo()), idempotencia: "nao-uuid" });
    expect((semIdem.body as { erro: unknown }).erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "idempotencia" } });
    expect(m.repo.recibos).toHaveLength(0);
  });

  it("porta_publica_nao_exige_sessao_e_nao_lista", async () => {
    const { app } = await preparar();
    expect((await request(app).get(ROTA)).status).toBe(404);
    expect((await request(app).get("/api/publico/v1/leads/qualquer")).status).toBe(404);
  });
});
