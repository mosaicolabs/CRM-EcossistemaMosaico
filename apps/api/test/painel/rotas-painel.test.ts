import request from "supertest";
import { describe, expect, it } from "vitest";
import { respostaPainelEquipe, respostaPainelFunil } from "@mosaico-crm/contracts";
import { novoId } from "@mosaico-crm/kernel";
import { resolverPeriodos } from "../../src/modules/painel/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/painel";
const PERIODO = "inicio=2026-11-01&fim=2026-11-30";

describe("painel.rotas (T1.9)", () => {
  it("so_ceo_e_gestores_veem_o_painel", async () => {
    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("ATENDENTE", "tok-atendente");
    await amb.entrar("GESTOR_AFILIADOS", "tok-afiliados");

    expect((await request(amb.app).get(`${BASE}/funil?${PERIODO}`)).status).toBe(401);
    const atendente = await request(amb.app).get(`${BASE}/funil?${PERIODO}`).set(auth("tok-atendente"));
    expect(atendente.status).toBe(403);
    expect((await request(amb.app).get(`${BASE}/equipe?${PERIODO}`).set(auth("tok-atendente"))).status).toBe(403);

    const ceo = await request(amb.app).get(`${BASE}/funil?${PERIODO}`).set(auth("tok-ceo"));
    expect(ceo.status).toBe(200);
    expect(ceo.headers["cache-control"]).toBe("no-store");
    const funil = respostaPainelFunil.parse(ceo.body);
    expect(funil.linhas.map((l) => l.jornada)).toEqual(["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"]);
    expect(funil.linhas.every((l) => l.atual.conversao === null)).toBe(true);

    const equipe = await request(amb.app).get(`${BASE}/equipe?${PERIODO}`).set(auth("tok-afiliados"));
    expect(equipe.status).toBe(200);
    const corpo = respostaPainelEquipe.parse(equipe.body);
    expect(corpo.escopo).toBe("JORNADA");
    expect(corpo.porJornada.map((l) => l.jornada)).toEqual(["AFILIADO"]);
    // O escopo do gestor de afiliados chega ao leitor (filtro no servidor).
    expect(amb.leitorPainel.consultasEquipe.at(-1)?.escopo).toEqual({ tipo: "JORNADA", jornada: "AFILIADO" });
  });

  it("painel_gestor_parceiro_filtrado_pela_carteira", async () => {
    const amb = await criarAmbienteHttp();
    const [contaA, contaB] = [novoId(), novoId()];
    // A carteira vem do banco do CRM (aqui, o repositório em memória do `acesso`), nunca do cliente.
    const gestor = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaA, contaB] });
    amb.mundo.identidade.aceitarToken("tok-gestor", { idExterno: gestor.idExterno!, emailVerificado: null });

    const fora = await request(amb.app).get(`${BASE}/funil?${PERIODO}&contaId=${novoId()}`).set(auth("tok-gestor"));
    expect(fora.status).toBe(404);
    expect(fora.body.erro.codigo).toBe("NAO_ENCONTRADO");
    const semConta = await request(amb.app).get(`${BASE}/funil?${PERIODO}`).set(auth("tok-gestor"));
    expect(semConta.status).toBe(400);
    const daCarteira = await request(amb.app).get(`${BASE}/funil?${PERIODO}&contaId=${contaB}`).set(auth("tok-gestor"));
    expect(daCarteira.status).toBe(200);
    expect(amb.leitorPainel.consultasFunil.at(-1)?.escopo).toEqual({ tipo: "CONTAS", contaIds: [contaB] });
  });

  it("consulta_invalida_responde_400", async () => {
    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    for (const q of [
      "inicio=2026-11-30&fim=2026-11-01",
      "inicio=2025-01-01&fim=2026-11-30",
      "inicio=2026-11-01",
      `${PERIODO}&agrupamento=responsavel`,
      `${PERIODO}&escopo=TUDO`,
      `${PERIODO}&contaId=nao-e-uuid`,
    ]) {
      const r = await request(amb.app).get(`${BASE}/funil?${q}`).set(auth("tok-ceo"));
      expect(r.status, q).toBe(400);
    }
  });

  it("periodo_anterior_tem_o_mesmo_tamanho", () => {
    const r = resolverPeriodos("2026-03-01", "2026-03-31");
    expect(r.ok && r.valor.anterior).toEqual({ inicio: "2026-01-29", fim: "2026-02-28" });
    const umDia = resolverPeriodos("2026-01-01", "2026-01-01");
    expect(umDia.ok && umDia.valor.anterior).toEqual({ inicio: "2025-12-31", fim: "2025-12-31" });
    expect(resolverPeriodos("2026-02-30", "2026-03-01").ok).toBe(false);
  });
});
