import { novoId, RelogioFixo } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { respostaAviso, respostaListaAvisos, respostaOutboxFalhou } from "@mosaico-crm/contracts";
import { novoAviso } from "../../src/modules/notificacoes/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/notificacoes";

describe("notificacoes.rotas (T1.8)", () => {
  it("lista_e_marca_so_os_proprios_avisos", async () => {
    const amb = await criarAmbienteHttp();
    const eu = await amb.entrar("ATENDENTE", "tok-eu");
    const outro = await amb.entrar("ATENDENTE", "tok-outro");
    const relogio = new RelogioFixo(new Date("2026-12-03T12:00:00.000Z"));
    const leadId = novoId();
    const meu1 = novoAviso({ usuarioId: eu.id, tipo: "LEAD_ATRIBUIDO", leadId, eventoId: novoId() }, relogio);
    relogio.avancar(1000);
    const meu2 = novoAviso({ usuarioId: eu.id, tipo: "PRAZO_ESTOURADO", leadId, eventoId: novoId() }, relogio);
    const alheio = novoAviso({ usuarioId: outro.id, tipo: "LEAD_ATRIBUIDO", leadId, eventoId: novoId() }, relogio);
    await amb.avisosRepo.gravar([meu1, meu2, alheio]);

    expect((await request(amb.app).get(`${BASE}/avisos`)).status).toBe(401);

    const lista = await request(amb.app).get(`${BASE}/avisos`).set(auth("tok-eu"));
    expect(lista.status).toBe(200);
    expect(lista.headers["cache-control"]).toBe("no-store");
    const corpo = respostaListaAvisos.parse(lista.body);
    expect(corpo.itens.map((a) => a.id)).toEqual([meu2.id, meu1.id]);
    expect(corpo).toMatchObject({ total: 2, naoLidos: 2 });

    // Marcar o próprio: 200 e idempotente.
    const lido = await request(amb.app).post(`${BASE}/avisos/${meu1.id}/lido`).set(auth("tok-eu"));
    expect(lido.status).toBe(200);
    expect(respostaAviso.parse(lido.body).lidoEm).not.toBeNull();
    expect((await request(amb.app).post(`${BASE}/avisos/${meu1.id}/lido`).set(auth("tok-eu"))).status).toBe(200);

    // Aviso de outra pessoa ou inexistente: 404, e nada muda.
    const alheioResp = await request(amb.app).post(`${BASE}/avisos/${alheio.id}/lido`).set(auth("tok-eu"));
    expect(alheioResp.status).toBe(404);
    expect(alheioResp.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect((await request(amb.app).post(`${BASE}/avisos/${novoId()}/lido`).set(auth("tok-eu"))).status).toBe(404);
    expect(amb.avisosRepo.avisos.find((a) => a.id === alheio.id)!.lidoEm).toBeNull();

    const naoLidos = respostaListaAvisos.parse(
      (await request(amb.app).get(`${BASE}/avisos?naoLidos=true`).set(auth("tok-eu"))).body,
    );
    expect(naoLidos.itens.map((a) => a.id)).toEqual([meu2.id]);
    expect(naoLidos.naoLidos).toBe(1);

    // Não dá para pedir os avisos de outra pessoa nem passar id inválido.
    expect((await request(amb.app).get(`${BASE}/avisos?usuarioId=${outro.id}`).set(auth("tok-eu"))).status).toBe(400);
    expect((await request(amb.app).post(`${BASE}/avisos/nao-e-id/lido`).set(auth("tok-eu"))).status).toBe(400);
  });

  it("outbox_falhou_so_ceo_consulta", async () => {
    const evento = {
      id: novoId(),
      tipo: "LeadAtribuido",
      tentativas: 5,
      ocorridoEm: new Date("2026-12-03T12:00:00.000Z"),
      ultimaTentativaAgendadaEm: new Date("2026-12-03T12:01:00.000Z"),
    };
    const amb = await criarAmbienteHttp({
      operacao: { outboxFalhou: { listar: async () => ({ itens: [evento], total: 1 }) } },
    });
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("ATENDENTE", "tok-at");
    await amb.entrar("GESTOR_AFILIADOS", "tok-ga");
    await amb.entrar("GESTOR_PARCEIRO", "tok-gp");
    const url = "/api/crm/v1/operacao/outbox/falhou";

    expect((await request(amb.app).get(url)).status).toBe(401);
    for (const t of ["tok-at", "tok-ga", "tok-gp"]) {
      const r = await request(amb.app).get(url).set(auth(t));
      expect(r.status).toBe(403);
      expect(r.body.itens).toBeUndefined();
    }
    const r = await request(amb.app).get(url).set(auth("tok-ceo"));
    expect(r.status).toBe(200);
    const corpo = respostaOutboxFalhou.parse(r.body);
    expect(corpo.itens).toEqual([
      { id: evento.id, tipo: "LeadAtribuido", tentativas: 5, ocorridoEm: "2026-12-03T12:00:00.000Z", ultimaTentativaAgendadaEm: "2026-12-03T12:01:00.000Z" },
    ]);
    expect(JSON.stringify(r.body)).not.toMatch(/dados|ultimoErro/);
    expect((await request(amb.app).get(`${url}?estado=PENDENTE`).set(auth("tok-ceo"))).status).toBe(400);
  });
});
