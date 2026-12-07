/**
 * Autorização HTTP das rotas de `/api/crm/v1/afiliados` (7 da Tarefa A e 4 da Tarefa B) (plano 005, Review Focus 1). Sem token:
 * 401. Atendente e gestor de parceiro: 403 `SEM_PERMISSAO`, inclusive com corpo inválido (a permissão
 * vem antes da validação). CEO e gestor de afiliados: 2xx. Lead de outra jornada: 409 com o motivo
 * `AVALIACAO_SO_PARA_AFILIADO`. Lead inexistente ou fora do alcance: 404 `NAO_ENCONTRADO`, sem
 * revelar que existe. EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */
import request from "supertest";
import { describe, expect, it } from "vitest";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";
import { PESOS_TESTE } from "./mundo.js";

const BASE = "/api/crm/v1/afiliados";
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const REQUEST_ID = "req-rotas-afiliados-1";

/** Ambiente com os quatro atores, um lead AFILIADO, um EMPRESA, um critério ligado e a avaliação aberta. */
async function cenario() {
  const amb = await criarAmbienteHttp();
  const ceo = await amb.entrar("CEO", "tok-ceo");
  await amb.entrar("GESTOR_AFILIADOS", "tok-gestor");
  await amb.entrar("ATENDENTE", "tok-atendente");
  await amb.entrar("GESTOR_PARCEIRO", "tok-parceiro");
  const afiliado = await amb.atendimento.novoLeadDeTeste({ jornada: "AFILIADO" });
  const empresa = await amb.atendimento.novoLeadDeTeste({ jornada: "EMPRESA" });
  const criterio = await amb.afiliados.criterios.salvar(ceo, { nome: "Critério EXEMPLO FICTÍCIO", requestId: REQUEST_ID });
  if (!criterio.ok) throw new Error(criterio.erro.mensagem);
  const aberta = await amb.afiliados.avaliacao.abrir(ceo, afiliado.id, REQUEST_ID);
  if (!aberta.ok) throw new Error(aberta.erro.mensagem);
  const regra = await amb.afiliados.regras.publicarNovaVersao(ceo, PESOS_TESTE, 5, REQUEST_ID);
  if (!regra.ok) throw new Error(regra.erro.mensagem);
  return { amb, afiliado, empresa, criterioId: criterio.valor.id };
}

type Metodo = "get" | "post" | "put";

interface Rota {
  nome: string;
  metodo: Metodo;
  url: (c: Awaited<ReturnType<typeof cenario>>) => string;
  corpo?: (c: Awaited<ReturnType<typeof cenario>>) => object;
  corpoInvalido?: object;
}

const ROTAS: Rota[] = [
  { nome: "GET /criterios", metodo: "get", url: () => `${BASE}/criterios` },
  {
    nome: "POST /criterios",
    metodo: "post",
    url: () => `${BASE}/criterios`,
    corpo: () => ({ nome: "Critério novo EXEMPLO FICTÍCIO" }),
    corpoInvalido: { nome: "" },
  },
  {
    nome: "PUT /criterios/:id",
    metodo: "put",
    url: (c) => `${BASE}/criterios/${c.criterioId}`,
    corpo: () => ({ nome: "Critério renomeado EXEMPLO FICTÍCIO" }),
    corpoInvalido: {},
  },
  {
    nome: "POST /criterios/:id/desativar",
    metodo: "post",
    url: (c) => `${BASE}/criterios/${c.criterioId}/desativar`,
  },
  {
    nome: "POST /avaliacoes",
    metodo: "post",
    url: () => `${BASE}/avaliacoes`,
    corpo: (c) => ({ leadId: c.afiliado.id }),
    corpoInvalido: { leadId: "nao-e-uuid" },
  },
  {
    nome: "GET /avaliacoes/:leadId",
    metodo: "get",
    url: (c) => `${BASE}/avaliacoes/${c.afiliado.id}`,
  },
  {
    nome: "PUT /avaliacoes/:leadId/criterios/:criterioId",
    metodo: "put",
    url: (c) => `${BASE}/avaliacoes/${c.afiliado.id}/criterios/${c.criterioId}`,
    corpo: () => ({ valor: "ATENDE" }),
    corpoInvalido: { valor: "TALVEZ" },
  },
  { nome: "GET /regras-nota/ativa", metodo: "get", url: () => `${BASE}/regras-nota/ativa` },
  { nome: "GET /regras-nota", metodo: "get", url: () => `${BASE}/regras-nota` },
  {
    nome: "POST /regras-nota",
    metodo: "post",
    url: () => `${BASE}/regras-nota`,
    corpo: () => ({ pesos: PESOS_TESTE, bonusMorno: 5 }),
    corpoInvalido: { pesos: { ...PESOS_TESTE, vendas: { inventado: 1 } }, bonusMorno: 5 },
  },
  {
    nome: "POST /avaliacoes/:leadId/nota",
    metodo: "post",
    url: (c) => `${BASE}/avaliacoes/${c.afiliado.id}/nota`,
  },
  // Tarefa E: lista de contas de parceiro para o direcionamento (só quem avalia).
  { nome: "GET /contas-parceiro", metodo: "get", url: () => `${BASE}/contas-parceiro` },
];

function enviar(c: Awaited<ReturnType<typeof cenario>>, rota: Rota, token: string | undefined, corpo?: object) {
  const base = request(c.amb.app);
  const url = rota.url(c);
  let r = rota.metodo === "get" ? base.get(url) : rota.metodo === "post" ? base.post(url) : base.put(url);
  if (token) r = r.set(auth(token));
  return corpo === undefined ? r : r.send(corpo);
}

describe("rotas de afiliados: autorização HTTP (plano 005, Tarefa A, correção)", () => {
  for (const rota of ROTAS) {
    it(`${rota.nome}: sem token 401; atendente e parceiro 403 antes da validação; CEO e gestor 2xx`, async () => {
      const c = await cenario();
      const corpo = rota.corpo?.(c);

      const semToken = await enviar(c, rota, undefined, corpo);
      expect(semToken.status).toBe(401);

      for (const token of ["tok-atendente", "tok-parceiro"]) {
        const negado = await enviar(c, rota, token, corpo);
        expect(negado.status).toBe(403);
        expect(negado.body.erro.codigo).toBe("SEM_PERMISSAO");
        if (rota.corpoInvalido) {
          const invalidoNegado = await enviar(c, rota, token, rota.corpoInvalido);
          expect(invalidoNegado.status).toBe(403);
          expect(invalidoNegado.body.erro.codigo).toBe("SEM_PERMISSAO");
        }
      }

      for (const token of ["tok-ceo", "tok-gestor"]) {
        const ok = await enviar(c, rota, token, corpo);
        expect(ok.status, `${token}: ${JSON.stringify(ok.body)}`).toBeGreaterThanOrEqual(200);
        expect(ok.status).toBeLessThan(300);
      }
    });
  }

  it("lead_de_outra_jornada_responde_conflito_com_motivo", async () => {
    const c = await cenario();
    const abrir = await enviar(c, ROTAS[4]!, "tok-ceo", { leadId: c.empresa.id });
    expect(abrir.status).toBe(409);
    expect(abrir.body.erro.codigo).toBe("CONFLITO");
    expect(abrir.body.erro.detalhes.motivo).toBe("AVALIACAO_SO_PARA_AFILIADO");

    const marcar = await enviar(c, ROTAS[6]!, "tok-ceo", { valor: "ATENDE" });
    expect(marcar.status).toBe(200);
    const marcarEmpresa = await request(c.amb.app)
      .put(`${BASE}/avaliacoes/${c.empresa.id}/criterios/${c.criterioId}`)
      .set(auth("tok-ceo"))
      .send({ valor: "ATENDE" });
    expect(marcarEmpresa.status).toBe(409);
    expect(marcarEmpresa.body.erro.detalhes.motivo).toBe("AVALIACAO_SO_PARA_AFILIADO");
  });

  it("lead_inexistente_ou_fora_do_alcance_responde_nao_encontrado", async () => {
    const c = await cenario();
    // O gestor de afiliados só enxerga leads AFILIADO: o de EMPRESA e o id inexistente são iguais para ele.
    const deOutra = await enviar(c, ROTAS[4]!, "tok-gestor", { leadId: c.empresa.id });
    const inexistente = await enviar(c, ROTAS[4]!, "tok-gestor", { leadId: novoId() });
    expect(deOutra.status).toBe(404);
    expect(deOutra.body.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(inexistente.status).toBe(404);
    expect(inexistente.body.erro).toEqual({ ...deOutra.body.erro, requestId: inexistente.body.erro.requestId });

    const lerDeOutra = await request(c.amb.app).get(`${BASE}/avaliacoes/${c.empresa.id}`).set(auth("tok-gestor"));
    expect(lerDeOutra.status).toBe(404);
    expect(lerDeOutra.body.erro.codigo).toBe("NAO_ENCONTRADO");
  });

  it("corpo_invalido_responde_validacao", async () => {
    const c = await cenario();
    const criterioSemNome = await enviar(c, ROTAS[1]!, "tok-ceo", { nome: "" });
    expect(criterioSemNome.status).toBe(400);
    expect(criterioSemNome.body.erro.codigo).toBe("VALIDACAO");

    const campoExtra = await enviar(c, ROTAS[4]!, "tok-ceo", { leadId: c.afiliado.id, id: novoId() });
    expect(campoExtra.status).toBe(400);
    expect(campoExtra.body.erro.codigo).toBe("VALIDACAO");

    const valorInvalido = await enviar(c, ROTAS[6]!, "tok-ceo", { valor: "TALVEZ" });
    expect(valorInvalido.status).toBe(400);
    expect(valorInvalido.body.erro.codigo).toBe("VALIDACAO");

    // Regra de nota: só valores do formulário e pontos de 0 a 100 (Tarefa B).
    const regraForaDoFormulario = await request(c.amb.app)
      .post(`${BASE}/regras-nota`)
      .set(auth("tok-ceo"))
      .send({ pesos: { ...PESOS_TESTE, vendas: { inventado: 5 } }, bonusMorno: 5 });
    expect(regraForaDoFormulario.status).toBe(400);
    expect(regraForaDoFormulario.body.erro.codigo).toBe("VALIDACAO");
    const regraComPontoDemais = await request(c.amb.app)
      .post(`${BASE}/regras-nota`)
      .set(auth("tok-ceo"))
      .send({ pesos: { ...PESOS_TESTE, vendas: { atual: 101 } }, bonusMorno: 5 });
    expect(regraComPontoDemais.status).toBe(400);
  });

  it("envelope_de_erro_sem_stack_nem_observacao", async () => {
    const c = await cenario();
    const segredo = "OBS-SECRETA-TEXTO-LIVRE";
    const observacaoLonga = `${segredo} ${"x".repeat(600)}`;
    const recusada = await request(c.amb.app)
      .put(`${BASE}/avaliacoes/${c.afiliado.id}/criterios/${c.criterioId}`)
      .set(auth("tok-ceo"))
      .send({ valor: "ATENDE", observacao: observacaoLonga });
    expect(recusada.status).toBe(400);
    expect(recusada.body.erro.codigo).toBe("VALIDACAO");

    const corpoTexto = JSON.stringify(recusada.body);
    expect(corpoTexto).not.toContain(segredo);
    expect(corpoTexto).not.toContain("stack");
    expect(c.amb.linhasDeLog.join("\n")).not.toContain(segredo);

    const negado = await request(c.amb.app)
      .put(`${BASE}/avaliacoes/${c.afiliado.id}/criterios/${c.criterioId}`)
      .set(auth("tok-atendente"))
      .send({ valor: "ATENDE", observacao: segredo });
    expect(JSON.stringify(negado.body)).not.toContain(segredo);
    expect(JSON.stringify(negado.body)).not.toContain("stack");
  });
});

/**
 * Rotas da Tarefa C (entrevista, decisão, reabrir e retomar): 401, 403 antes da validação, 404 sem
 * revelar o lead, 400 no corpo inválido e 2xx para CEO e gestor de afiliados (um cenário novo por
 * ator, porque a decisão só acontece uma vez).
 */
type CenarioC = Awaited<ReturnType<typeof cenario>> & { parceira: string };

async function cenarioC(preparo?: (c: CenarioC) => Promise<void>): Promise<CenarioC> {
  const base = await cenario();
  const c: CenarioC = { ...base, parceira: base.amb.afiliados.contas.adicionarParceira() };
  await preparo?.(c);
  return c;
}

const CEO_DO = (c: CenarioC) => c.amb.mundo.usuarios;

async function decidirPorCasoDeUso(c: CenarioC, decisao: "RECUSAR" | "PEDIR_COMPLEMENTO") {
  const ceo = (await CEO_DO(c).listar({ limite: 50, deslocamento: 0 })).itens.find((u) => u.perfil === "CEO")!;
  const r = await c.amb.afiliados.decisoes.decidir(c.afiliado.id, decisao, [], "Motivo EXEMPLO FICTÍCIO", ceo, REQUEST_ID);
  if (!r.ok) throw new Error(r.erro.mensagem);
}

interface RotaC {
  nome: string;
  sufixo: string;
  corpo: (c: CenarioC) => object;
  corpoInvalido: object;
  status: number;
  preparo?: (c: CenarioC) => Promise<void>;
}

const ROTAS_C: RotaC[] = [
  {
    nome: "POST /avaliacoes/:leadId/entrevistas",
    sufixo: "entrevistas",
    corpo: () => ({ realizadaEm: "2026-12-01T15:00:00.000Z", anotacoes: "Anotações EXEMPLO FICTÍCIO" }),
    corpoInvalido: { realizadaEm: "ontem", anotacoes: "" },
    status: 201,
  },
  {
    nome: "POST /avaliacoes/:leadId/decisao",
    sufixo: "decisao",
    corpo: (c) => ({ decisao: "APROVAR", frentes: [c.parceira] }),
    corpoInvalido: { decisao: "TALVEZ" },
    status: 200,
  },
  {
    nome: "POST /avaliacoes/:leadId/reabrir",
    sufixo: "reabrir",
    corpo: () => ({ motivo: "Motivo EXEMPLO FICTÍCIO" }),
    corpoInvalido: { motivo: "" },
    status: 200,
    preparo: (c) => decidirPorCasoDeUso(c, "RECUSAR"),
  },
  {
    nome: "POST /avaliacoes/:leadId/retomar",
    sufixo: "retomar",
    corpo: () => ({}),
    corpoInvalido: { extra: 1 },
    status: 200,
    preparo: (c) => decidirPorCasoDeUso(c, "PEDIR_COMPLEMENTO"),
  },
];

describe("rotas de afiliados: autorização HTTP (plano 005, Tarefa C)", () => {
  for (const rota of ROTAS_C) {
    it(`${rota.nome}: 401, 403 antes da validação, 404, 400 e 2xx`, async () => {
      const c = await cenarioC(rota.preparo);
      const url = (leadId: string) => `${BASE}/avaliacoes/${leadId}/${rota.sufixo}`;
      const post = (leadId: string, token: string | undefined, corpo: object) => {
        let r = request(c.amb.app).post(url(leadId));
        if (token) r = r.set(auth(token));
        return r.send(corpo);
      };

      expect((await post(c.afiliado.id, undefined, rota.corpo(c))).status).toBe(401);
      for (const token of ["tok-atendente", "tok-parceiro"]) {
        for (const corpo of [rota.corpo(c), rota.corpoInvalido]) {
          const negado = await post(c.afiliado.id, token, corpo);
          expect(negado.status).toBe(403);
          expect(negado.body.erro.codigo).toBe("SEM_PERMISSAO");
        }
      }
      // Gestor de afiliados não enxerga o lead de EMPRESA: igual a inexistente.
      for (const leadId of [c.empresa.id, novoId()]) {
        const fora = await post(leadId, "tok-gestor", rota.corpo(c));
        expect(fora.status).toBe(404);
        expect(fora.body.erro.codigo).toBe("NAO_ENCONTRADO");
      }
      const invalido = await post(c.afiliado.id, "tok-ceo", rota.corpoInvalido);
      expect(invalido.status).toBe(400);
      expect(invalido.body.erro.codigo).toBe("VALIDACAO");
      const ok = await post(c.afiliado.id, "tok-gestor", rota.corpo(c));
      expect(ok.status, JSON.stringify(ok.body)).toBe(rota.status);
    });

    it(`${rota.nome}: CEO também consegue (2xx)`, async () => {
      const c = await cenarioC(rota.preparo);
      const ok = await request(c.amb.app)
        .post(`${BASE}/avaliacoes/${c.afiliado.id}/${rota.sufixo}`)
        .set(auth("tok-ceo"))
        .send(rota.corpo(c));
      expect(ok.status, JSON.stringify(ok.body)).toBe(rota.status);
    });
  }

  it("decisao_com_motivos_de_conflito_na_api", async () => {
    const c = await cenarioC();
    const url = `${BASE}/avaliacoes/${c.afiliado.id}/decisao`;
    const semFrente = await request(c.amb.app).post(url).set(auth("tok-ceo")).send({ decisao: "APROVAR", frentes: [] });
    expect(semFrente.status).toBe(409);
    expect(semFrente.body.erro.detalhes.motivo).toBe("APROVAR_SEM_FRENTE");
    const semMotivo = await request(c.amb.app).post(url).set(auth("tok-ceo")).send({ decisao: "RECUSAR" });
    expect(semMotivo.body.erro.detalhes.motivo).toBe("RECUSAR_SEM_MOTIVO");
    const naoParceira = await request(c.amb.app).post(url).set(auth("tok-ceo")).send({ decisao: "APROVAR", frentes: [novoId()] });
    expect(naoParceira.body.erro.detalhes.motivo).toBe("FRENTE_NAO_E_PARCEIRO");
    const empresa = await request(c.amb.app)
      .post(`${BASE}/avaliacoes/${c.empresa.id}/decisao`)
      .set(auth("tok-ceo"))
      .send({ decisao: "APROVAR", frentes: [c.parceira] });
    expect(empresa.status).toBe(409);
    expect(empresa.body.erro.detalhes.motivo).toBe("AVALIACAO_SO_PARA_AFILIADO");
  });
});

/**
 * Liberação (plano 005, Tarefa D): `POST /avaliacoes/:leadId/liberacao`, só `afiliados.liberar` (CEO).
 * Sem token: 401. Gestor de afiliados, atendente e gestor de parceiro: 403 antes da validação (mesmo
 * com corpo inválido). Lead inexistente: 404 sem revelar nada. Corpo inválido: 400. CEO: 200.
 * Sem aprovação: 409 `LIBERAR_SEM_APROVACAO`; de novo: 409 `LIBERACAO_JA_CONFIRMADA`. Observação só no corpo.
 */
describe("rotas de afiliados: liberação HTTP (plano 005, Tarefa D)", () => {
  const URL_LIBERACAO = (leadId: string) => `${BASE}/avaliacoes/${leadId}/liberacao`;
  const OBSERVACAO_HTTP = "Observação EXEMPLO FICTÍCIO da liberação";

  /** Cenário aprovado: a liberação só é possível depois da decisão APROVAR com uma conta de parceiro. */
  async function cenarioD() {
    const c = await cenarioC();
    const ceo = (await c.amb.mundo.usuarios.listar({ limite: 50, deslocamento: 0 })).itens.find((u) => u.perfil === "CEO")!;
    const r = await c.amb.afiliados.decisoes.decidir(c.afiliado.id, "APROVAR", [c.parceira as Id], null, ceo, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    return c;
  }

  it("liberacao_so_ceo_responde_2xx_e_negados_antes_da_validacao", async () => {
    const c = await cenarioD();
    expect((await request(c.amb.app).post(URL_LIBERACAO(c.afiliado.id)).send({})).status).toBe(401);

    for (const token of ["tok-gestor", "tok-atendente", "tok-parceiro"]) {
      for (const corpo of [{}, { observacao: 123 }]) {
        const negado = await request(c.amb.app).post(URL_LIBERACAO(c.afiliado.id)).set(auth(token)).send(corpo);
        expect(negado.status, token).toBe(403);
        expect(negado.body.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }

    const ok = await request(c.amb.app)
      .post(URL_LIBERACAO(c.afiliado.id))
      .set(auth("tok-ceo"))
      .send({ observacao: OBSERVACAO_HTTP });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.estado).toBe("LIBERADO");
    expect(JSON.stringify(ok.body)).not.toContain(OBSERVACAO_HTTP);
    expect(c.amb.linhasDeLog.join("\n")).not.toContain(OBSERVACAO_HTTP);
  });

  it("liberacao_lead_inexistente_responde_nao_encontrado_e_corpo_invalido_400", async () => {
    const c = await cenarioD();
    const inexistente = await request(c.amb.app).post(URL_LIBERACAO(novoId())).set(auth("tok-ceo")).send({});
    expect(inexistente.status).toBe(404);
    expect(inexistente.body.erro.codigo).toBe("NAO_ENCONTRADO");

    const invalido = await request(c.amb.app)
      .post(URL_LIBERACAO(c.afiliado.id))
      .set(auth("tok-ceo"))
      .send({ observacao: "x".repeat(1001) });
    expect(invalido.status).toBe(400);
    expect(invalido.body.erro.codigo).toBe("VALIDACAO");
    expect(JSON.stringify(invalido.body)).not.toContain("xxxxxxxxxx");
  });

  it("liberacao_com_motivos_de_conflito_na_api", async () => {
    const semAprovacao = await cenarioC();
    const r1 = await request(semAprovacao.amb.app)
      .post(URL_LIBERACAO(semAprovacao.afiliado.id))
      .set(auth("tok-ceo"))
      .send({});
    expect(r1.status).toBe(409);
    expect(r1.body.erro.detalhes.motivo).toBe("LIBERAR_SEM_APROVACAO");

    const c = await cenarioD();
    await request(c.amb.app).post(URL_LIBERACAO(c.afiliado.id)).set(auth("tok-ceo")).send({});
    const r2 = await request(c.amb.app).post(URL_LIBERACAO(c.afiliado.id)).set(auth("tok-ceo")).send({});
    expect(r2.status).toBe(409);
    expect(r2.body.erro.detalhes.motivo).toBe("LIBERACAO_JA_CONFIRMADA");
  });
});
