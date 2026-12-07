import { novoId } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Perfil } from "../../src/modules/acesso/index.js";
import { EXEMPLO_FICTICIO_ETAPAS_PADRAO, FUNIL_PADRAO_ID } from "../../src/modules/atendimento/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/atendimento";
const [NOVO, EM_CONTATO, , , PERDIDO] = EXEMPLO_FICTICIO_ETAPAS_PADRAO.map((e) => e.id);

describe("atendimento.funis.http", () => {
  it("sem_token_401", async () => {
    const { app } = await criarAmbienteHttp();
    expect((await request(app).get(`${BASE}/funis`)).status).toBe(401);
    expect((await request(app).post(`${BASE}/leads/${novoId()}/etapa`).send({ etapaId: novoId() })).status).toBe(401);
  });

  it("so_ceo_configura_funis", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    const id = novoId();
    const outros: Perfil[] = ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"];
    for (const [i, perfil] of outros.entries()) {
      const token = `tok-${i}`;
      await amb.entrar(perfil, token);
      const tentativas = [
        request(app).get(`${BASE}/funis`).set(auth(token)),
        request(app).post(`${BASE}/funis`).set(auth(token)).send({ escopo: "CONTA", contaId: id }),
        request(app).post(`${BASE}/funis`).set(auth(token)).send({ lixo: true }),
        request(app).get(`${BASE}/funis/${id}`).set(auth(token)),
        request(app).patch(`${BASE}/funis/${id}`).set(auth(token)).send({ nome: "X" }),
        request(app).delete(`${BASE}/funis/${id}`).set(auth(token)),
        request(app).post(`${BASE}/funis/${id}/etapas`).set(auth(token)).send({ nome: "X", categoriaBase: "NOVO" }),
        request(app).patch(`${BASE}/funis/${id}/etapas/${id}`).set(auth(token)).send({ nome: "X" }),
        request(app).post(`${BASE}/funis/${id}/etapas/${id}/excluir`).set(auth(token)).send({}),
      ];
      for (const [k, r] of (await Promise.all(tentativas)).entries()) {
        expect(r.status, `${perfil} tentativa ${k}`).toBe(403);
        expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }
  });

  it("fluxo_do_ceo_e_movimento_de_etapa", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    await amb.entrar("CEO", "tok-ceo");
    const atendente = await amb.entrar("ATENDENTE", "tok-at");
    await amb.entrar("ATENDENTE", "tok-outro");
    const ceo = auth("tok-ceo");
    const r0 = await amb.atendimento.semear.executar({ requestId: "r", exemploFicticio: true });
    expect(r0.ok).toBe(true);

    const lista = await request(app).get(`${BASE}/funis`).set(ceo);
    expect(lista.status).toBe(200);
    expect(lista.body.itens[0]).toMatchObject({ id: FUNIL_PADRAO_ID, escopo: "PADRAO", contaId: null });
    expect(lista.body.itens[0].etapas.every((e: { exemploFicticio: boolean }) => e.exemploFicticio)).toBe(true);

    // Etapa sem categoria é recusada pelo contrato; campo extra também.
    const semCategoria = await request(app).post(`${BASE}/funis/${FUNIL_PADRAO_ID}/etapas`).set(ceo).send({ nome: "X" });
    expect(semCategoria.status).toBe(400);
    const extra = await request(app).post(`${BASE}/funis/${FUNIL_PADRAO_ID}/etapas`).set(ceo).send({ nome: "X", categoriaBase: "NOVO", z: 1 });
    expect(extra.status).toBe(400);

    const conta = amb.atendimento.novaConta();
    const criado = await request(app).post(`${BASE}/funis`).set(ceo).send({ escopo: "CONTA", contaId: conta, nome: "Funil da conta X" });
    expect(criado.status).toBe(201);
    expect(criado.body).toMatchObject({ escopo: "CONTA", contaId: conta, campanhaId: null, nome: "Funil da conta X" });
    const misturado = await request(app).post(`${BASE}/funis`).set(ceo).send({ escopo: "CONTA", campanhaId: novoId() });
    expect(misturado.status).toBe(400);

    const aprovada = await request(app)
      .patch(`${BASE}/funis/${FUNIL_PADRAO_ID}/etapas/${EM_CONTATO}`)
      .set(ceo)
      .send({ exemploFicticio: false, nome: "Primeiro contato" });
    expect(aprovada.status).toBe(200);
    expect(aprovada.body).toMatchObject({ nome: "Primeiro contato", exemploFicticio: false, categoriaBase: "EM_ANDAMENTO" });

    // Movimento: só CEO ou responsável; quem não pode recebe 404.
    const lead = await amb.atendimento.novoLeadDeTeste({ responsavelId: atendente.id });
    expect(lead.etapaId).toBe(NOVO);
    const doOutro = await request(app).post(`${BASE}/leads/${lead.id}/etapa`).set(auth("tok-outro")).send({ etapaId: EM_CONTATO });
    expect(doOutro.status).toBe(404);
    const semMotivo = await request(app).post(`${BASE}/leads/${lead.id}/etapa`).set(auth("tok-at")).send({ etapaId: PERDIDO });
    expect(semMotivo.status).toBe(400);
    expect(semMotivo.body.erro.detalhes).toEqual({ campo: "motivo" });
    const movido = await request(app).post(`${BASE}/leads/${lead.id}/etapa`).set(auth("tok-at")).send({ etapaId: PERDIDO, motivo: "Escolheu outro fornecedor" });
    expect(movido.status).toBe(200);
    expect(movido.body).toEqual({ id: lead.id, jornada: "EMPRESA", funilId: FUNIL_PADRAO_ID, etapaId: PERDIDO, categoriaBase: "PERDIDO", estado: "PERDIDO" });

    // Excluir etapa com lead exige destino.
    const semDestino = await request(app).post(`${BASE}/funis/${FUNIL_PADRAO_ID}/etapas/${PERDIDO}/excluir`).set(ceo).send({});
    expect(semDestino.status).toBe(409);
    expect(semDestino.body.erro.detalhes).toEqual({ campo: "destinoEtapaId", motivo: "ETAPA_COM_LEADS_DESTINO" });
    const excluida = await request(app).post(`${BASE}/funis/${FUNIL_PADRAO_ID}/etapas/${PERDIDO}/excluir`).set(ceo).send({ destinoEtapaId: EM_CONTATO });
    expect(excluida.status).toBe(200);
    expect(excluida.body).toEqual({ leadsMovidos: 1 });

    // Log: modelo da rota, sem ids crus nem o motivo.
    const log = amb.linhasDeLog.join("\n");
    expect(log).toContain(`${BASE}/leads/:id/etapa`);
    expect(log).not.toContain(lead.id);
    expect(log).not.toContain("fornecedor");
  });
});
