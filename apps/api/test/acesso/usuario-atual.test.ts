import { describe, expect, it } from "vitest";
import { criarMundo, REQUEST_ID } from "./mundo.js";

describe("acesso.obter-usuario-atual", () => {
  it("usuario_ativo_e_encontrado_pelo_id_externo", async () => {
    const m = criarMundo();
    const u = await m.semear({ perfil: "ATENDENTE", idExterno: "user_a" });
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_a",
      emailVerificado: null,
      requestId: REQUEST_ID,
    });
    expect(r.ok && r.valor.id).toBe(u.id);
  });

  it("conta_de_portal_nao_entra_no_crm", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "CEO" });
    // identidade válida no Clerk, mas sem usuário interno (ex.: cliente do portal)
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_portal",
      emailVerificado: "cliente@exemplo.test",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("usuario_inativo_por_id_externo_e_negado", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "ATENDENTE", estado: "INATIVO", idExterno: "user_i" });
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_i",
      emailVerificado: "x@exemplo.test",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("convidado_vinculado_pelo_email_verificado", async () => {
    const m = criarMundo();
    const c = await m.semear({
      perfil: "GESTOR_AFILIADOS",
      estado: "CONVIDADO",
      idExterno: null,
      email: "convidada@exemplo.test",
    });
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_nova",
      emailVerificado: "  Convidada@Exemplo.TEST ",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.id).toBe(c.id);
    expect(r.valor.estado).toBe("ATIVO");
    expect(r.valor.idExterno).toBe("user_nova");
    const salvo = await m.usuarios.buscarPorId(c.id);
    expect(salvo?.estado).toBe("ATIVO");
    expect(m.auditoria.registros).toHaveLength(1);
    expect(m.auditoria.registros[0]?.acao).toBe("usuario.vinculado");
    expect(m.auditoria.registros[0]?.atorId).toBe(c.id);
  });

  it("convidado_nao_vincula_sem_email_verificado", async () => {
    const m = criarMundo();
    const c = await m.semear({
      perfil: "ATENDENTE",
      estado: "CONVIDADO",
      idExterno: null,
      email: "convidada@exemplo.test",
    });
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_nova",
      emailVerificado: null,
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
    const salvo = await m.usuarios.buscarPorId(c.id);
    expect(salvo?.estado).toBe("CONVIDADO");
    expect(salvo?.idExterno).toBeNull();
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("inativo_com_o_mesmo_email_nao_e_revinculado", async () => {
    const m = criarMundo();
    await m.semear({
      perfil: "ATENDENTE",
      estado: "INATIVO",
      idExterno: null,
      email: "ex@exemplo.test",
    });
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_x",
      emailVerificado: "ex@exemplo.test",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_PERMISSAO");
  });
});
