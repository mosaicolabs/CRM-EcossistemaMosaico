import { novoId } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Perfil } from "../../src/modules/acesso/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/catalogo";

async function ambienteComCeo() {
  const amb = await criarAmbienteHttp();
  await amb.entrar("CEO", "tok-ceo");
  return amb;
}

describe("catalogo.http", () => {
  it("sem_token_401", async () => {
    const { app } = await criarAmbienteHttp();
    const r = await request(app).get(`${BASE}/contas`);
    expect(r.status).toBe(401);
  });

  it("so_ceo_altera_catalogo", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    const outros: Perfil[] = ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"];
    const id = novoId();
    for (const [i, perfil] of outros.entries()) {
      const token = `tok-${i}`;
      await amb.entrar(perfil, token);
      const tentativas = [
        request(app).get(`${BASE}/contas`).set(auth(token)),
        request(app).post(`${BASE}/contas`).set(auth(token)).send({ tipo: "PARCEIRO", nome: "X" }),
        request(app).patch(`${BASE}/contas/${id}`).set(auth(token)).send({ nome: "Y" }),
        request(app).delete(`${BASE}/contas/${id}`).set(auth(token)),
        request(app).post(`${BASE}/ofertas`).set(auth(token)).send({}),
        request(app).get(`${BASE}/chaves`).set(auth(token)),
        request(app).post(`${BASE}/chaves`).set(auth(token)).send({}),
        request(app).post(`${BASE}/chaves/${id}/ativar`).set(auth(token)),
        request(app).post(`${BASE}/chaves/${id}/desativar`).set(auth(token)),
        // Corpo inválido também é 403: a permissão vem antes da validação.
        request(app).post(`${BASE}/landings`).set(auth(token)).send("lixo"),
      ];
      for (const [j, r] of (await Promise.all(tentativas)).entries()) {
        expect(r.status, `${perfil}, tentativa ${j}`).toBe(403);
        expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }
    expect((await amb.catalogo.repo.listarContas({ limite: 10, deslocamento: 0 })).total).toBe(0);
  });

  it("ceo_cria_conta_oferta_chave_e_ativacao_sem_fila_e_FILA_SEM_RESPONSAVEL", async () => {
    const { app, catalogo, linhasDeLog } = await ambienteComCeo();
    const conta = await request(app)
      .post(`${BASE}/contas`)
      .set(auth("tok-ceo"))
      .send({ tipo: "INTERNA", nome: "Mosaico" });
    expect(conta.status).toBe(201);
    expect(conta.body).toEqual({ id: conta.body.id, tipo: "INTERNA", nome: "Mosaico", nivelPortal: null, codigoFrente: null });

    const oferta = await request(app)
      .post(`${BASE}/ofertas`)
      .set(auth("tok-ceo"))
      .send({ contaId: conta.body.id, nome: "Diagnóstico de vendas", jornada: "EMPRESA", aquisicao: "ATIVA" });
    expect(oferta.status).toBe(201);
    expect(oferta.body.aquisicao).toBe("ATIVA");

    const chave = await request(app)
      .post(`${BASE}/chaves`)
      .set(auth("tok-ceo"))
      .send({ ofertaId: oferta.body.id, rotulo: "Site · Diagnóstico" });
    expect(chave.status).toBe(201);
    expect(chave.body).toMatchObject({ jornada: "EMPRESA", estado: "INATIVA", filaId: null, ativadaEm: null });
    expect(chave.body.valor).toMatch(/^cf_[A-Za-z0-9_-]{32}$/);

    const ativar = await request(app).post(`${BASE}/chaves/${chave.body.id}/ativar`).set(auth("tok-ceo"));
    expect(ativar.status).toBe(409);
    expect(ativar.body.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");

    // Com fila e responsável ativo (dublê), ativa.
    const fila = novoId();
    catalogo.verificadorDeFila.definirResponsavelAtivo(fila, true);
    const comFila = await request(app)
      .patch(`${BASE}/chaves/${chave.body.id}`)
      .set(auth("tok-ceo"))
      .send({ filaId: fila });
    expect(comFila.status).toBe(200);
    const ativada = await request(app).post(`${BASE}/chaves/${chave.body.id}/ativar`).set(auth("tok-ceo"));
    expect(ativada.status).toBe(200);
    expect(ativada.body.estado).toBe("ATIVA");

    const lista = await request(app).get(`${BASE}/chaves?estado=ATIVA`).set(auth("tok-ceo"));
    expect(lista.status).toBe(200);
    expect(lista.body).toMatchObject({ total: 1, limite: 20, deslocamento: 0 });

    // O valor da chave nunca vai para o log; o log traz o modelo da rota, sem ids.
    const log = linhasDeLog.join("\n");
    expect(log).not.toContain(chave.body.valor);
    expect(log).toContain("/api/crm/v1/catalogo/chaves/:id/ativar");
  });

  it("corpo_com_campo_extra_e_recusado_jornada_nao_vem_do_cliente", async () => {
    const { app } = await ambienteComCeo();
    const conta = await request(app).post(`${BASE}/contas`).set(auth("tok-ceo")).send({ tipo: "INTERNA", nome: "M" });
    const oferta = await request(app)
      .post(`${BASE}/ofertas`)
      .set(auth("tok-ceo"))
      .send({ contaId: conta.body.id, nome: "Renda Mosaico", jornada: "AFILIADO" });
    const comJornada = await request(app)
      .post(`${BASE}/chaves`)
      .set(auth("tok-ceo"))
      .send({ ofertaId: oferta.body.id, rotulo: "R", jornada: "EMPRESA" });
    expect(comJornada.status).toBe(400);
    expect(comJornada.body.erro.codigo).toBe("VALIDACAO");

    const comEstado = await request(app)
      .post(`${BASE}/chaves`)
      .set(auth("tok-ceo"))
      .send({ ofertaId: oferta.body.id, rotulo: "R", estado: "ATIVA" });
    expect(comEstado.status).toBe(400);

    const comValor = await request(app)
      .post(`${BASE}/chaves`)
      .set(auth("tok-ceo"))
      .send({ ofertaId: oferta.body.id, rotulo: "R", valor: "cf_escolhido_pelo_cliente_000000000" });
    expect(comValor.status).toBe(400);
  });

  it("conta_interna_com_portal_400_e_validacao_sem_ecoar_valor", async () => {
    const { app } = await ambienteComCeo();
    const r = await request(app)
      .post(`${BASE}/contas`)
      .set(auth("tok-ceo"))
      .send({ tipo: "INTERNA", nome: "Interna", nivelPortal: "2_LISTA" });
    expect(r.status).toBe(400);
    expect(r.body.erro.detalhes).toEqual({ campo: "nivelPortal" });

    const id = await request(app).patch(`${BASE}/contas/nao-e-uuid`).set(auth("tok-ceo")).send({ nome: "X" });
    expect(id.status).toBe(400);
    expect(JSON.stringify(id.body)).not.toContain("nao-e-uuid");

    const vazio = await request(app).patch(`${BASE}/contas/${novoId()}`).set(auth("tok-ceo")).send({});
    expect(vazio.status).toBe(400);
  });

  it("recurso_inexistente_404_e_remover_com_dependentes_409", async () => {
    const { app } = await ambienteComCeo();
    const inexistente = await request(app).patch(`${BASE}/ofertas/${novoId()}`).set(auth("tok-ceo")).send({ nome: "X" });
    expect(inexistente.status).toBe(404);

    const conta = await request(app).post(`${BASE}/contas`).set(auth("tok-ceo")).send({ tipo: "PARCEIRO", nome: "AVENOS" });
    await request(app)
      .post(`${BASE}/ofertas`)
      .set(auth("tok-ceo"))
      .send({ contaId: conta.body.id, nome: "Som ambiente", jornada: "COMPRADOR_PARCEIRO" });
    const remover = await request(app).delete(`${BASE}/contas/${conta.body.id}`).set(auth("tok-ceo"));
    expect(remover.status).toBe(409);
    expect(remover.body.erro.codigo).toBe("CONFLITO");
    expect(remover.body.erro.detalhes.motivo).toBe("CONTA_EM_USO");
  });

  it("listagem_pagina_com_limite_maximo", async () => {
    const { app } = await ambienteComCeo();
    const acima = await request(app).get(`${BASE}/contas?limite=51`).set(auth("tok-ceo"));
    expect(acima.status).toBe(400);
    const filtroDesconhecido = await request(app).get(`${BASE}/contas?jornada=AFILIADO`).set(auth("tok-ceo"));
    expect(filtroDesconhecido.status).toBe(400);
    const ok = await request(app).get(`${BASE}/contas?tipo=PARCEIRO&limite=5`).set(auth("tok-ceo"));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ itens: [], total: 0, limite: 5, deslocamento: 0 });
  });
});
