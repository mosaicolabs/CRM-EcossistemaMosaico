import request from "supertest";
import { describe, expect, it } from "vitest";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

// Rotas do portal (`/api/portal/v1`) com os dublês do módulo `parceiros`: sem banco. O isolamento
// real, com o PostgreSQL e as leituras reais, está em isolamento.integracao.test.ts.

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const PERIODO = "inicio=2026-11-01&fim=2026-11-30";
const SEM_REQUEST_ID = (corpo: { erro: Record<string, unknown> }) => ({
  erro: Object.fromEntries(Object.entries(corpo.erro).filter(([chave]) => chave !== "requestId")),
});

/** Conta de portal ATIVA com token; devolve o id da conta. */
async function contaComToken(
  amb: Awaited<ReturnType<typeof criarAmbienteHttp>>,
  nivel: "1_AGREGADO" | "2_LISTA" | "3_STATUS",
  nome: string,
  token: string,
): Promise<Id> {
  const conta = amb.portal.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: nivel, nome });
  await amb.portal.entrarNaConta({ contaId: conta.id, token, email: `${token}@example.com` });
  return conta.id;
}

const PESSOAL = ["Maria Pessoal", "+55 11 90000-0002", "maria.pessoal@example.com"];

describe("parceiros.rotas_portal", () => {
  it("parceiro_A_pedindo_lead_de_B_recebe_nao_encontrado", async () => {
    const amb = await criarAmbienteHttp();
    const contaA = await contaComToken(amb, "2_LISTA", "Conta A EXEMPLO FICTÍCIO", "tok-a");
    const contaB = await contaComToken(amb, "3_STATUS", "Conta B EXEMPLO FICTÍCIO", "tok-b");
    const leadDeB = novoId();
    amb.parceiros.leads.adicionar({
      id: leadDeB,
      contaId: contaB,
      nome: "Lead de B EXEMPLO FICTÍCIO",
      telefone: "+55 11 90000-0003",
      email: "b@example.com",
      respostas: { p: "x" },
      etapa: { id: novoId(), nome: "Ganho", categoria: "GANHO" },
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    const de = await request(amb.app).get(`/api/portal/v1/leads/${leadDeB}`).set(auth("tok-a"));
    const inexistente = await request(amb.app).get(`/api/portal/v1/leads/${novoId()}`).set(auth("tok-a"));

    expect(de.status).toBe(404);
    expect(de.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(SEM_REQUEST_ID(de.body)).toEqual(SEM_REQUEST_ID(inexistente.body));
    expect(JSON.stringify(de.body)).not.toContain("Lead de B");
    expect(contaA).not.toBe(contaB);
  });

  it("parceiro_A_pedindo_metrica_de_B_recebe_nao_encontrado", async () => {
    const amb = await criarAmbienteHttp();
    await contaComToken(amb, "2_LISTA", "Conta A EXEMPLO FICTÍCIO", "tok-a");
    const contaB = await contaComToken(amb, "3_STATUS", "Conta B EXEMPLO FICTÍCIO", "tok-b");
    const campanhaDeB = novoId();
    const nichoDeB = novoId();
    amb.parceiros.referencias.campanha(contaB, campanhaDeB);
    amb.parceiros.referencias.nicho(contaB, nichoDeB, campanhaDeB);
    amb.parceiros.numeros.preparar(contaB, { entradas: 9, ganhos: 4 });

    const chamadas = [
      `/api/portal/v1/resumo?${PERIODO}&contaId=${contaB}`,
      `/api/portal/v1/funil?${PERIODO}&campanhaId=${campanhaDeB}`,
      `/api/portal/v1/funil?${PERIODO}&nichoId=${nichoDeB}`,
    ];
    const inexistente = await request(amb.app).get(`/api/portal/v1/funil?${PERIODO}&campanhaId=${novoId()}`).set(auth("tok-a"));
    for (const url of chamadas) {
      const r = await request(amb.app).get(url).set(auth("tok-a"));
      expect(r.status, url).toBe(404);
      expect(r.body.erro.codigo, url).toBe("NAO_ENCONTRADO");
      expect(SEM_REQUEST_ID(r.body), url).toEqual(SEM_REQUEST_ID(inexistente.body));
      expect(JSON.stringify(r.body), url).not.toContain('"entradas":9');
    }
  });

  it("nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta", async () => {
    const amb = await criarAmbienteHttp();
    const conta = await contaComToken(amb, "1_AGREGADO", "Conta C EXEMPLO FICTÍCIO", "tok-c");
    amb.parceiros.leads.adicionar({
      id: novoId(),
      contaId: conta,
      nome: PESSOAL[0]!,
      telefone: PESSOAL[1]!,
      email: PESSOAL[2]!,
      respostas: { pergunta: PESSOAL[0] },
      etapa: { id: novoId(), nome: "Novo", categoria: "NOVO" },
      campanha: "Campanha EXEMPLO FICTÍCIO",
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    amb.parceiros.numeros.preparar(conta, { entradas: 1 });

    const rotasLivres = [`/api/portal/v1/resumo?${PERIODO}`, `/api/portal/v1/funil?${PERIODO}`, "/api/portal/v1/landings", "/api/portal/v1/sessao"];
    for (const url of rotasLivres) {
      const r = await request(amb.app).get(url).set(auth("tok-c"));
      expect(r.status, url).toBe(200);
      for (const texto of PESSOAL) expect(JSON.stringify(r.body), url).not.toContain(texto);
    }
    const lista = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}`).set(auth("tok-c"));
    expect(lista.status).toBe(403);
    expect(lista.body.erro.codigo).toBe("SEM_PERMISSAO");
    const detalhe = await request(amb.app).get(`/api/portal/v1/leads/${novoId()}`).set(auth("tok-c"));
    expect(detalhe.status).toBe(403);
    expect(detalhe.body.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("rebaixar_nivel_corta_dados_na_hora", async () => {
    const amb = await criarAmbienteHttp();
    const conta = await contaComToken(amb, "2_LISTA", "Conta D EXEMPLO FICTÍCIO", "tok-d");
    amb.parceiros.leads.adicionar({
      id: novoId(),
      contaId: conta,
      nome: PESSOAL[0]!,
      telefone: PESSOAL[1]!,
      email: PESSOAL[2]!,
      respostas: null,
      etapa: { id: novoId(), nome: "Ganho", categoria: "GANHO" },
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    const antes = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}`).set(auth("tok-d"));
    expect(antes.status).toBe(200);
    expect(antes.body.itens).toHaveLength(1);

    amb.portal.contas.alterarNivel(conta, "1_AGREGADO");
    const lista = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}`).set(auth("tok-d"));
    expect(lista.status).toBe(403);
    const resumo = await request(amb.app).get(`/api/portal/v1/resumo?${PERIODO}`).set(auth("tok-d"));
    expect(resumo.status).toBe(200);
    for (const texto of PESSOAL) expect(JSON.stringify(resumo.body)).not.toContain(texto);
  });

  it("portal_nao_revela_possivel_mesmo_contato", async () => {
    const amb = await criarAmbienteHttp();
    const conta = await contaComToken(amb, "3_STATUS", "Conta E EXEMPLO FICTÍCIO", "tok-e");
    const lead = novoId();
    amb.parceiros.leads.adicionar({
      id: lead,
      contaId: conta,
      nome: "Pessoa EXEMPLO FICTÍCIO",
      telefone: "+55 11 90000-0004",
      email: "pessoa@example.com",
      respostas: null,
      etapa: { id: novoId(), nome: "Novo", categoria: "NOVO" },
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    const r = await request(amb.app).get(`/api/portal/v1/leads/${lead}`).set(auth("tok-e"));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body).toLowerCase()).not.toContain("mesmo");
  });

  it("contaId_do_cliente_e_ignorado", async () => {
    const amb = await criarAmbienteHttp();
    const contaA = await contaComToken(amb, "2_LISTA", "Conta A EXEMPLO FICTÍCIO", "tok-a");
    const contaB = await contaComToken(amb, "2_LISTA", "Conta B EXEMPLO FICTÍCIO", "tok-b");
    amb.parceiros.leads.adicionar({
      id: novoId(),
      contaId: contaA,
      nome: "Lead de A EXEMPLO FICTÍCIO",
      telefone: null,
      email: null,
      respostas: null,
      etapa: { id: novoId(), nome: "Novo", categoria: "NOVO" },
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    amb.parceiros.leads.adicionar({
      id: novoId(),
      contaId: contaB,
      nome: "Lead de B EXEMPLO FICTÍCIO",
      telefone: null,
      email: null,
      respostas: null,
      etapa: { id: novoId(), nome: "Novo", categoria: "NOVO" },
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    // Corpo/query com a conta do outro: a lista só mostra a da sessão (contaId próprio é aceito).
    const propria = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}&contaId=${contaA}`).set(auth("tok-a"));
    expect(propria.status).toBe(200);
    expect(propria.body.itens.map((i: { nome: string }) => i.nome)).toEqual(["Lead de A EXEMPLO FICTÍCIO"]);
    const doOutro = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}&contaId=${contaB}`).set(auth("tok-a"));
    expect(doOutro.status).toBe(404);
    expect(doOutro.body.erro.codigo).toBe("NAO_ENCONTRADO");
    const semQuery = await request(amb.app).get(`/api/portal/v1/leads?${PERIODO}`).set(auth("tok-b")).send({ contaId: contaA });
    expect(semQuery.body.itens.map((i: { nome: string }) => i.nome)).toEqual(["Lead de B EXEMPLO FICTÍCIO"]);
  });

  it("detalhe_traz_etapas_do_funil_do_lead_sem_possivel_mesmo_contato", async () => {
    const amb = await criarAmbienteHttp();
    const contaA = await contaComToken(amb, "2_LISTA", "Conta A EXEMPLO FICTÍCIO", "tok-a");
    const contaB = await contaComToken(amb, "3_STATUS", "Conta B EXEMPLO FICTÍCIO", "tok-b");
    const etapaNovo = { id: novoId(), nome: "Novo", categoria: "NOVO" as const };
    const etapaGanho = { id: novoId(), nome: "Ganho", categoria: "GANHO" as const };
    const leadDeA = novoId();
    const leadDeB = novoId();
    amb.parceiros.leads.adicionar({
      id: leadDeA,
      contaId: contaA,
      nome: "Lead de A EXEMPLO FICTÍCIO",
      telefone: null,
      email: null,
      respostas: null,
      etapa: etapaNovo,
      etapasDoFunil: [etapaNovo, etapaGanho],
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });
    amb.parceiros.leads.adicionar({
      id: leadDeB,
      contaId: contaB,
      nome: "Lead de B EXEMPLO FICTÍCIO",
      telefone: null,
      email: null,
      respostas: null,
      etapa: etapaNovo,
      etapasDoFunil: [etapaNovo, etapaGanho],
      campanha: null,
      nicho: null,
      entregueEm: new Date("2026-11-10T12:00:00.000Z"),
    });

    const proprio = await request(amb.app).get(`/api/portal/v1/leads/${leadDeA}`).set(auth("tok-a"));
    expect(proprio.status).toBe(200);
    expect(proprio.body.etapas).toEqual([
      { id: etapaNovo.id, nome: "Novo", categoria: "NOVO" },
      { id: etapaGanho.id, nome: "Ganho", categoria: "GANHO" },
    ]);
    expect(JSON.stringify(proprio.body)).not.toContain("possivelMesmoContato");

    const doOutro = await request(amb.app).get(`/api/portal/v1/leads/${leadDeB}`).set(auth("tok-a"));
    expect(doOutro.status).toBe(404);
    expect(doOutro.body.erro.codigo).toBe("NAO_ENCONTRADO");
  });
});
