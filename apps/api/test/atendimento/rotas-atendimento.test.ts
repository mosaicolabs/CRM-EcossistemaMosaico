import { novoId } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { Perfil } from "../../src/modules/acesso/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/atendimento";
/** EXEMPLO FICTÍCIO (D4): 8h–18h de segunda a sexta. */
const SEG_A_SEX = [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: "08:00", fim: "18:00" }));

describe("atendimento.http", () => {
  it("sem_token_401", async () => {
    const { app } = await criarAmbienteHttp();
    expect((await request(app).get(`${BASE}/filas`)).status).toBe(401);
    expect((await request(app).put(`${BASE}/eu/disponibilidade`).send({ disponivel: true })).status).toBe(401);
  });

  it("so_ceo_configura_filas_e_horarios", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    const outros: Perfil[] = ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"];
    const id = novoId();
    for (const [i, perfil] of outros.entries()) {
      const token = `tok-${i}`;
      await amb.entrar(perfil, token);
      const tentativas = [
        request(app).get(`${BASE}/filas`).set(auth(token)),
        request(app).post(`${BASE}/filas`).set(auth(token)).send({ nome: "X", jornada: "EMPRESA", contas: [id] }),
        request(app).post(`${BASE}/filas`).set(auth(token)).send({ lixo: true }),
        request(app).patch(`${BASE}/filas/${id}`).set(auth(token)).send({ nome: "Y" }),
        request(app).put(`${BASE}/filas/${id}/horario`).set(auth(token)).send({ intervalos: SEG_A_SEX }),
        request(app).put(`${BASE}/filas/${id}/prazo`).set(auth(token)).send({ minutos: 30 }),
        request(app).post(`${BASE}/filas/${id}/ativar`).set(auth(token)),
        request(app).post(`${BASE}/filas/${id}/desativar`).set(auth(token)),
        request(app).get(`${BASE}/filas/${id}/membros`).set(auth(token)),
        request(app).post(`${BASE}/filas/${id}/membros`).set(auth(token)).send({ usuarioId: id }),
        request(app).delete(`${BASE}/filas/${id}/membros/${id}`).set(auth(token)),
        request(app).get(`${BASE}/atendentes/${id}`).set(auth(token)),
        request(app).put(`${BASE}/atendentes/${id}/horario`).set(auth(token)).send({ intervalos: SEG_A_SEX }),
      ];
      for (const [k, r] of (await Promise.all(tentativas)).entries()) {
        expect(r.status, `${perfil} tentativa ${k}`).toBe(403);
        expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }
  });

  it("fluxo_do_ceo_e_interruptor_do_atendente", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    await amb.entrar("CEO", "tok-ceo");
    const atendente = await amb.entrar("ATENDENTE", "tok-at");
    const ceo = auth("tok-ceo");
    const conta = amb.atendimento.novaConta();

    const criada = await request(app).post(`${BASE}/filas`).set(ceo).send({ nome: "Empresas", jornada: "EMPRESA", contas: [conta] });
    expect(criada.status).toBe(201);
    expect(criada.body).toMatchObject({ reserva: false, jornada: "EMPRESA", contas: [conta], horario: null, prazoPrimeiroContatoMin: null, estado: "INATIVA" });
    const filaId = criada.body.id as string;

    const semHorario = await request(app).post(`${BASE}/filas/${filaId}/ativar`).set(ceo);
    expect(semHorario.status).toBe(409);
    expect(semHorario.body.erro.detalhes).toEqual({ campo: "horario", motivo: "FILA_SEM_HORARIO" });

    const horario = await request(app).put(`${BASE}/filas/${filaId}/horario`).set(ceo).send({ intervalos: SEG_A_SEX });
    expect(horario.status).toBe(200);
    expect(horario.body.horario).toEqual(SEG_A_SEX);

    const semPrazo = await request(app).post(`${BASE}/filas/${filaId}/ativar`).set(ceo);
    expect(semPrazo.status).toBe(409);
    expect(semPrazo.body.erro.detalhes).toEqual({ campo: "prazoPrimeiroContatoMin", motivo: "FILA_SEM_PRAZO" });

    expect((await request(app).put(`${BASE}/filas/${filaId}/prazo`).set(ceo).send({ minutos: 30 })).status).toBe(200);
    const ativa = await request(app).post(`${BASE}/filas/${filaId}/ativar`).set(ceo);
    expect(ativa.status).toBe(200);
    expect(ativa.body.estado).toBe("ATIVA");

    const membro = await request(app).post(`${BASE}/filas/${filaId}/membros`).set(ceo).send({ usuarioId: atendente.id });
    expect(membro.status).toBe(201);
    const membros = await request(app).get(`${BASE}/filas/${filaId}/membros`).set(ceo);
    expect(membros.body.itens.map((m: { usuarioId: string }) => m.usuarioId)).toEqual([atendente.id]);

    const trabalho = await request(app).put(`${BASE}/atendentes/${atendente.id}/horario`).set(ceo).send({ intervalos: SEG_A_SEX });
    expect(trabalho.status).toBe(200);
    expect(trabalho.body).toEqual({ usuarioId: atendente.id, disponivel: false, horarioTrabalho: SEG_A_SEX });

    // O atendente liga só o próprio interruptor; o alvo é a sessão, não um id do corpo.
    const comId = await request(app).put(`${BASE}/eu/disponibilidade`).set(auth("tok-at")).send({ disponivel: true, usuarioId: novoId() });
    expect(comId.status).toBe(400);
    const ligado = await request(app).put(`${BASE}/eu/disponibilidade`).set(auth("tok-at")).send({ disponivel: true });
    expect(ligado.status).toBe(200);
    expect(ligado.body).toMatchObject({ usuarioId: atendente.id, disponivel: true });
    const eu = await request(app).get(`${BASE}/eu`).set(auth("tok-at"));
    expect(eu.body).toEqual({ usuarioId: atendente.id, disponivel: true, horarioTrabalho: SEG_A_SEX });

    // Disponível agora no rodízio (quinta 03/12/2026, 10h em São Paulo).
    const agora = new Date("2026-12-03T13:00:00.000Z");
    const disponiveis = await amb.atendimento.filas.atendentesDisponiveis(filaId as never, agora);
    expect(disponiveis.map((u) => u.id)).toEqual([atendente.id]);

    const lista = await request(app).get(`${BASE}/filas?limite=5`).set(ceo);
    expect(lista.body).toMatchObject({ total: 1, limite: 5, deslocamento: 0 });

    const sai = await request(app).delete(`${BASE}/filas/${filaId}/membros/${atendente.id}`).set(ceo);
    expect(sai.status).toBe(204);

    // O log traz o modelo da rota, nunca o id cru.
    const log = amb.linhasDeLog.join("\n");
    expect(log).toContain(`${BASE}/filas/:id/ativar`);
    expect(log).not.toContain(filaId);
  });

  it("corpo_invalido_400_sem_ecoar_valor", async () => {
    const amb = await criarAmbienteHttp();
    const { app } = amb;
    await amb.entrar("CEO", "tok-ceo");
    const ceo = auth("tok-ceo");
    const id = novoId();
    const casos: Array<[request.Test, string]> = [
      [request(app).put(`${BASE}/filas/${id}/horario`).set(ceo).send({ intervalos: [{ dia: 1, inicio: "25:00", fim: "26:00" }] }), "intervalos.0.inicio"],
      [request(app).put(`${BASE}/filas/${id}/horario`).set(ceo).send({ intervalos: [] }), "intervalos"],
      [request(app).put(`${BASE}/filas/${id}/prazo`).set(ceo).send({ minutos: 0 }), "minutos"],
      [request(app).put(`${BASE}/filas/${id}/prazo`).set(ceo).send({ minutos: 30, padrao: true }), "corpo"],
      [request(app).post(`${BASE}/filas`).set(ceo).send({ nome: "X", jornada: "OUTRA", contas: [id] }), "jornada"],
      [request(app).post(`${BASE}/filas`).set(ceo).send({ nome: "X", jornada: "EMPRESA", contas: [] }), "contas"],
      [request(app).post(`${BASE}/filas`).set(ceo).send({ nome: "X", jornada: "EMPRESA", contas: [id], reserva: true }), "corpo"],
      [request(app).patch(`${BASE}/filas/nao-e-uuid`).set(ceo).send({ nome: "X" }), "id"],
    ];
    for (const [pedido, campo] of casos) {
      const r = await pedido;
      expect(r.status).toBe(400);
      expect(r.body.erro.codigo).toBe("VALIDACAO");
      expect(r.body.erro.detalhes?.campo ?? "corpo").toBe(campo);
      expect(JSON.stringify(r.body)).not.toContain("25:00");
    }
    // Horário com sobreposição passa no contrato e é recusado pelo domínio.
    const conta = amb.atendimento.novaConta();
    const f = await request(app).post(`${BASE}/filas`).set(ceo).send({ nome: "Z", jornada: "AFILIADO", contas: [conta] });
    const sobreposto = await request(app)
      .put(`${BASE}/filas/${f.body.id}/horario`)
      .set(ceo)
      .send({ intervalos: [{ dia: 1, inicio: "08:00", fim: "12:00" }, { dia: 1, inicio: "11:00", fim: "13:00" }] });
    expect(sobreposto.status).toBe(400);
    expect((await request(app).post(`${BASE}/filas/${novoId()}/ativar`).set(ceo)).status).toBe(404);
  });

  it("usuario_inativo_nao_mexe_no_interruptor", async () => {
    const amb = await criarAmbienteHttp();
    const ceo = await amb.entrar("CEO", "tok-ceo");
    const at = await amb.entrar("ATENDENTE", "tok-at");
    await amb.mundo.desativarUsuario.executar(ceo, { usuarioId: at.id, requestId: "r" });
    const r = await request(amb.app).put(`${BASE}/eu/disponibilidade`).set(auth("tok-at")).send({ disponivel: true });
    expect([401, 403]).toContain(r.status);
  });
});
