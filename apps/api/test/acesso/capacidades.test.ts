import { novoId } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { exigir } from "../../src/modules/acesso/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";
import { criarMundo } from "./mundo.js";
import { criarMundoContasPortal } from "./mundo-contas-portal.js";

describe("acesso.capacidades", () => {
  it("atendente_nao_configura_catalogo", async () => {
    const m = criarMundo();
    const atendente = await m.semear({ perfil: "ATENDENTE" });
    const r = exigir(atendente, "catalogo.configurar");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    expect(exigir(atendente, "leads.trabalhar").ok).toBe(true);
  });

  it("atendente_nao_gerencia_usuarios", async () => {
    const m = criarMundo();
    const atendente = await m.semear({ perfil: "ATENDENTE" });
    const r = exigir(atendente, "usuarios.gerenciar");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    // e o caso de uso também recusa
    const c = await m.convidarUsuario.executar(atendente, {
      email: "novo@exemplo.test",
      nome: "Novo",
      perfil: "ATENDENTE",
      requestId: "r",
    });
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("ceo_tem_todas_as_capacidades", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    for (const c of [
      "usuarios.gerenciar",
      "auditoria.ver",
      "catalogo.configurar",
      "filas.configurar",
      "funis.configurar",
      "leads.ver",
      "leads.trabalhar",
      "afiliados.avaliar",
      "afiliados.liberar",
      "painel.ver",
    ] as const) {
      expect(exigir(ceo, c).ok).toBe(true);
    }
  });

  it("so_ceo_gerencia_contas_portal", async () => {
    const m = criarMundoContasPortal();
    expect(exigir(await m.semear({ perfil: "CEO" }), "portal.gerenciar").ok).toBe(true);
    for (const perfil of ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"] as const) {
      const u = await m.semear({ perfil });
      expect(exigir(u, "portal.gerenciar")).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    }
    // As três rotas do CRM (lista, convite, liberar e bloquear) recusam os outros perfis com 403.
    const { app, entrar, portal } = await criarAmbienteHttp();
    const conta = portal.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    for (const [perfil, token] of [
      ["GESTOR_PARCEIRO", "t-gp"],
      ["GESTOR_AFILIADOS", "t-ga"],
      ["ATENDENTE", "t-at"],
    ] as const) {
      await entrar(perfil, token);
      const h = { Authorization: `Bearer ${token}` };
      const lista = await request(app).get("/api/crm/v1/contas-portal").set(h);
      const convite = await request(app).post("/api/crm/v1/contas-portal").set(h).send({ contaId: conta.id, email: "c@exemplo.test" });
      const liberar = await request(app).post(`/api/crm/v1/contas-portal/${conta.id}/liberar`).set(h);
      const bloquear = await request(app).post(`/api/crm/v1/contas-portal/${conta.id}/bloquear`).set(h);
      for (const r of [lista, convite, liberar, bloquear]) {
        expect(r.status).toBe(403);
        expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }
  });

  it("gestor_afiliados_avalia_mas_nao_gerencia_usuarios", async () => {
    const m = criarMundo();
    const g = await m.semear({ perfil: "GESTOR_AFILIADOS" });
    expect(exigir(g, "afiliados.avaliar").ok).toBe(true);
    expect(exigir(g, "usuarios.gerenciar").ok).toBe(false);
    expect(exigir(g, "auditoria.ver").ok).toBe(false);
  });

  it("gestor_parceiro_so_ve_suas_contas", async () => {
    const m = criarMundo();
    const dentro = novoId();
    const fora = novoId();
    const gestor = await m.semear({ perfil: "GESTOR_PARCEIRO", contas: [dentro] });
    expect(exigir(gestor, "leads.ver", { contaId: dentro }).ok).toBe(true);
    const r = exigir(gestor, "leads.ver", { contaId: fora });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    expect(exigir(gestor, "afiliados.avaliar", { contaId: dentro }).ok).toBe(false);
  });

  it("gestor_parceiro_sem_escopo_negado", async () => {
    const m = criarMundo();
    const gestor = await m.semear({ perfil: "GESTOR_PARCEIRO", contas: [novoId()] });
    for (const escopo of [undefined, {}, { contaId: undefined }]) {
      const r = exigir(gestor, "leads.ver", escopo);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    }
    // os demais perfis não dependem de escopo de conta
    const ceo = await m.semear({ perfil: "CEO" });
    const atendente = await m.semear({ perfil: "ATENDENTE" });
    expect(exigir(ceo, "leads.ver").ok).toBe(true);
    expect(exigir(atendente, "leads.ver").ok).toBe(true);
  });

  it("matriz_de_capacidades_inclui_afiliados_liberar_so_no_ceo", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    expect(exigir(ceo, "afiliados.liberar").ok).toBe(true);
    for (const perfil of ["GESTOR_AFILIADOS", "GESTOR_PARCEIRO", "ATENDENTE"] as const) {
      const outro = await m.semear({ perfil, contas: perfil === "GESTOR_PARCEIRO" ? [novoId()] : [] });
      const r = exigir(outro, "afiliados.liberar");
      expect(r.ok, perfil).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    }
    // o gestor de afiliados continua avaliando e decidindo, mas não libera
    const gestor = await m.semear({ perfil: "GESTOR_AFILIADOS" });
    expect(exigir(gestor, "afiliados.avaliar").ok).toBe(true);
  });

  it("usuario_inativo_negado", async () => {
    const m = criarMundo();
    const inativo = await m.semear({ perfil: "CEO", estado: "INATIVO" });
    const convidado = await m.semear({ perfil: "CEO", estado: "CONVIDADO", idExterno: null });
    for (const u of [inativo, convidado]) {
      const r = exigir(u, "painel.ver");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    }
  });
});
