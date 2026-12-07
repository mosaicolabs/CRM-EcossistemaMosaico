import request from "supertest";
import { describe, expect, it } from "vitest";
import { KPIS_PAINEL_AFILIADOS, respostaPainelAfiliados } from "@mosaico-crm/contracts";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, PERFIS, type Usuario } from "../../src/modules/acesso/index.js";
import { atorPainelDe, PainelAfiliados } from "../../src/modules/painel/index.js";
import { LeitorPainelAfiliadosEmMemoria } from "../../src/modules/painel/testes/leitor-painel-afiliados-memoria.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

// Dados fixos, EXEMPLO FICTÍCIO: nenhum nome, contato ou número real.
const PERIODO = "inicio=2026-11-01&fim=2026-11-30";
const BASE = "/api/crm/v1/painel";
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

function usuario(perfil: Usuario["perfil"], contas: Id[] = []): Usuario {
  const agora = new Date("2026-12-04T12:00:00.000Z");
  return { id: novoId(), idExterno: "user_x", email: "x@exemplo.test", nome: "Nome de Teste", perfil, estado: "ATIVO", contasNaCarteira: contas, criadoEm: agora, atualizadoEm: agora };
}

function casos(leitor = new LeitorPainelAfiliadosEmMemoria()) {
  return new PainelAfiliados({ leitor });
}

describe("painel.afiliados (plano 005, Tarefa G)", () => {
  it("painel_afiliados_so_ceo_e_gestor_afiliados", async () => {
    // A permissão é a capacidade `afiliados.avaliar` da matriz do `acesso` (só CEO e gestor de afiliados).
    for (const perfil of PERFIS) {
      const ator = atorPainelDe(usuario(perfil));
      const r = await casos().resumo(ator, { inicio: "2026-11-01", fim: "2026-11-30" });
      const deveVer = CAPACIDADES_POR_PERFIL[perfil].includes("afiliados.avaliar");
      expect(r.ok, perfil).toBe(deveVer);
      if (!r.ok) expect(r.erro.codigo, perfil).toBe("SEM_PERMISSAO");
    }
    expect(PERFIS.filter((p) => CAPACIDADES_POR_PERFIL[p].includes("afiliados.avaliar")).sort()).toEqual(["CEO", "GESTOR_AFILIADOS"]);

    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("GESTOR_AFILIADOS", "tok-afiliados");
    await amb.entrar("GESTOR_PARCEIRO", "tok-parceiro");
    await amb.entrar("ATENDENTE", "tok-atendente");
    expect((await request(amb.app).get(`${BASE}/afiliados?${PERIODO}`)).status).toBe(401);
    expect((await request(amb.app).get(`${BASE}/afiliados?${PERIODO}`).set(auth("tok-atendente"))).status).toBe(403);
    expect((await request(amb.app).get(`${BASE}/afiliados?${PERIODO}`).set(auth("tok-parceiro"))).status).toBe(403);
    const ceo = await request(amb.app).get(`${BASE}/afiliados?${PERIODO}`).set(auth("tok-ceo"));
    expect(ceo.status).toBe(200);
    expect(ceo.headers["cache-control"]).toBe("no-store");
    expect((await request(amb.app).get(`${BASE}/afiliados?${PERIODO}`).set(auth("tok-afiliados"))).status).toBe(200);
    // Parâmetro fora do contrato (ex.: jornada) responde 400: não há corte por outra jornada.
    expect((await request(amb.app).get(`${BASE}/afiliados?${PERIODO}&jornada=EMPRESA`).set(auth("tok-ceo"))).status).toBe(400);
  });

  it("kpi_tem_definicao", async () => {
    for (const [chave, kpi] of Object.entries(KPIS_PAINEL_AFILIADOS)) {
      expect(kpi.nome.trim(), chave).not.toBe("");
      expect(kpi.definicao.trim().length, chave).toBeGreaterThan(20);
      expect(kpi.fonte.trim(), chave).not.toBe("");
    }
    // A resposta leva as definições junto: cada KPI numérico tem a sua.
    const leitor = new LeitorPainelAfiliadosEmMemoria();
    const r = await casos(leitor).resumo(atorPainelDe(usuario("CEO")), { inicio: "2026-11-01", fim: "2026-11-30" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    respostaPainelAfiliados.parse(r.valor);
    for (const chave of ["cadastros", "emAvaliacao", "aprovados", "recusados", "liberados", "tempoMedioAvaliacaoHoras", "mornos", "frios"]) {
      expect(r.valor.definicoes[chave], chave).toBeDefined();
    }
  });

  it("afiliados_nunca_somados_com_outras_jornadas", async () => {
    const leitor = new LeitorPainelAfiliadosEmMemoria();
    leitor.resumoPreparado = {
      cadastros: 3,
      emAvaliacao: 1,
      semAvaliacao: 0,
      aprovados: 1,
      recusados: 1,
      liberados: 0,
      tempoMedioAvaliacaoHoras: 12.5,
      mornos: 2,
      frios: 1,
    };
    const r = await casos(leitor).resumo(atorPainelDe(usuario("GESTOR_AFILIADOS")), { inicio: "2026-11-01", fim: "2026-11-30" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    // Só a jornada AFILIADO: nenhuma chave de outra jornada, nem total geral.
    const texto = JSON.stringify(r.valor);
    expect(texto).not.toMatch(/EMPRESA|COMPRADOR_PARCEIRO|"total"/);
    // O leitor recebe só o período: não há parâmetro de jornada na consulta.
    expect(Object.keys(leitor.consultas[0] ?? {})).toEqual(["periodos"]);
  });

  it("periodo_invalido_responde_validacao", async () => {
    const r = await casos().resumo(atorPainelDe(usuario("CEO")), { inicio: "2026-11-30", fim: "2026-11-01" });
    expect(r.ok ? null : r.erro.codigo).toBe("VALIDACAO");
  });
});
