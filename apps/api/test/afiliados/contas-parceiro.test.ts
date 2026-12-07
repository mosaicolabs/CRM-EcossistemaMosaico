/**
 * Lista das contas de parceiro para o direcionamento (plano 005, Tarefa E, decisão 2). Quem avalia
 * (`afiliados.avaliar`) vê; atendente e gestor de parceiro recebem 403 `SEM_PERMISSAO`. A lista traz só
 * id, nome e frente, e só contas PARCEIRO. EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const ROTA = "/api/crm/v1/afiliados/contas-parceiro";
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe("GET /afiliados/contas-parceiro (Tarefa E)", () => {
  it("lista_so_contas_de_parceiro_com_id_nome_e_frente", async () => {
    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("GESTOR_AFILIADOS", "tok-gestor");
    const comFrente = amb.afiliados.contas.adicionarParceira(undefined, { nome: "Parceira Free EXEMPLO FICTÍCIO", codigoFrente: "free" });
    const semFrente = amb.afiliados.contas.adicionarParceira(undefined, { nome: "Parceira sem frente EXEMPLO FICTÍCIO", codigoFrente: null });

    const r = await request(amb.app).get(ROTA).set(auth("tok-gestor"));
    expect(r.status).toBe(200);
    expect(r.body.itens.map((i: { id: string }) => i.id).sort()).toEqual([comFrente, semFrente].sort());
    for (const item of r.body.itens) expect(Object.keys(item).sort()).toEqual(["codigoFrente", "id", "nome"]);
    expect(r.body.itens.find((i: { id: string }) => i.id === comFrente)).toEqual({
      id: comFrente,
      nome: "Parceira Free EXEMPLO FICTÍCIO",
      codigoFrente: "free",
    });
  });

  it("ceo_tambem_ve_a_lista", async () => {
    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    const r = await request(amb.app).get(ROTA).set(auth("tok-ceo"));
    expect(r.status).toBe(200);
    expect(r.body.itens).toEqual([]);
  });
});
