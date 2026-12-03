import { novoId } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { FILA_RESERVA_ID } from "../../src/modules/atendimento/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/atendimento";

describe("atendimento.distribuicao.http", () => {
  it("sem_token_401", async () => {
    const { app } = await criarAmbienteHttp();
    expect((await request(app).post(`${BASE}/leads/${novoId()}/responsavel`).send({ responsavelId: novoId() })).status).toBe(401);
    expect((await request(app).put(`${BASE}/filas/${novoId()}/auto-redistribuicao`).send({ ligada: true })).status).toBe(401);
  });

  it("auto_redistribuicao_so_ceo_e_desligada_por_padrao", async () => {
    const amb = await criarAmbienteHttp();
    const ceo = await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("ATENDENTE", "tok-at");
    const { filaId } = await amb.atendimento.filaPronta(ceo);
    const lista = await request(amb.app).get(`${BASE}/filas`).set(auth("tok-ceo"));
    expect(lista.body.itens.find((f: { id: string }) => f.id === filaId)).toMatchObject({ autoRedistribuir: false });

    const negado = await request(amb.app).put(`${BASE}/filas/${filaId}/auto-redistribuicao`).set(auth("tok-at")).send({ ligada: true });
    expect(negado.status).toBe(403);
    const invalido = await request(amb.app).put(`${BASE}/filas/${filaId}/auto-redistribuicao`).set(auth("tok-ceo")).send({ ligada: "sim" });
    expect(invalido.status).toBe(400);
    const ligado = await request(amb.app).put(`${BASE}/filas/${filaId}/auto-redistribuicao`).set(auth("tok-ceo")).send({ ligada: true });
    expect(ligado.status).toBe(200);
    expect(ligado.body).toMatchObject({ id: filaId, autoRedistribuir: true });
  });

  it("redistribuir_pelo_gestor", async () => {
    const amb = await criarAmbienteHttp();
    const ceo = await amb.entrar("CEO", "tok-ceo");
    const atendente = await amb.entrar("ATENDENTE", "tok-at");
    await amb.entrar("ATENDENTE", "tok-outro");
    const semeado = await amb.atendimento.semear.executar({ requestId: "r", exemploFicticio: true });
    expect(semeado.ok).toBe(true);
    const lead = await amb.atendimento.novoLeadDeTeste({ responsavelId: atendente.id });
    const url = `${BASE}/leads/${lead.id}/responsavel`;

    // Corpo estrito.
    expect((await request(amb.app).post(url).set(auth("tok-ceo")).send({ responsavelId: "x" })).status).toBe(400);
    expect((await request(amb.app).post(url).set(auth("tok-ceo")).send({ responsavelId: ceo.id, z: 1 })).status).toBe(400);
    // O responsável vê o lead, mas não é gestor; outro atendente nem sabe que o lead existe.
    expect((await request(amb.app).post(url).set(auth("tok-at")).send({ responsavelId: ceo.id })).status).toBe(403);
    expect((await request(amb.app).post(url).set(auth("tok-outro")).send({ responsavelId: ceo.id })).status).toBe(404);

    const r = await request(amb.app).post(url).set(auth("tok-ceo")).send({ responsavelId: ceo.id });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ leadId: lead.id, responsavelId: ceo.id, filaUsada: FILA_RESERVA_ID, naReserva: true });

    // Log: modelo da rota, sem ids crus.
    const log = amb.linhasDeLog.join("\n");
    expect(log).toContain(`${BASE}/leads/:id/responsavel`);
    expect(log).not.toContain(lead.id);
  });
});
