import type { Transacao } from "@mosaico-crm/kernel";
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

  it("login_sem_convite_nao_toma_trava_de_administracao", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "CEO" });
    // convidado desativado (INATIVO) e e-mail desconhecido: nenhum dos dois pode tomar a trava
    await m.semear({ perfil: "ATENDENTE", estado: "INATIVO", idExterno: null, email: "ex@exemplo.test" });
    let travas = 0;
    m.usuarios.travarAdministracao = async () => {
      travas += 1;
    };
    for (const email of ["desconhecida@exemplo.test", "ex@exemplo.test"]) {
      const r = await m.obterUsuarioAtual.executar({
        idExterno: "user_sem_convite",
        emailVerificado: email,
        requestId: REQUEST_ID,
      });
      expect(r.ok).toBe(false);
    }
    expect(travas).toBe(0);
  });

  it("login_com_convite_ainda_trava_a_administracao", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null, email: "c@exemplo.test" });
    let travas = 0;
    const original = m.usuarios.travarAdministracao.bind(m.usuarios);
    m.usuarios.travarAdministracao = async () => {
      travas += 1;
      await original();
    };
    const r = await m.obterUsuarioAtual.executar({
      idExterno: "user_c",
      emailVerificado: "c@exemplo.test",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    expect(travas).toBe(1);
  });

  it("primeiros_logins_simultaneos_do_mesmo_usuario_ambos_entram", async () => {
    const m = criarMundo();
    const c = await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null, email: "dupla@exemplo.test" });
    // força a corrida: os dois pedidos erram a busca fora da transação e só depois serializam
    const original = m.usuarios.buscarPorIdExterno.bind(m.usuarios);
    let foraDaTx = 0;
    m.usuarios.buscarPorIdExterno = async (idExterno: string, tx?: Transacao) =>
      tx === undefined && foraDaTx++ < 2 ? null : original(idExterno);
    const entrada = { idExterno: "user_dupla", emailVerificado: "dupla@exemplo.test", requestId: REQUEST_ID };
    const a = await m.obterUsuarioAtual.executar(entrada);
    const b = await m.obterUsuarioAtual.executar(entrada);
    expect(a.ok && a.valor.id).toBe(c.id);
    expect(b.ok && b.valor.id).toBe(c.id);
    expect(m.auditoria.registros.filter((r) => r.acao === "usuario.vinculado")).toHaveLength(1);
  });

  it("segundo_login_nao_reativa_usuario_desativado_depois_do_vinculo", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "ATENDENTE", estado: "INATIVO", idExterno: "user_z", email: "z@exemplo.test" });
    const original = m.usuarios.buscarPorIdExterno.bind(m.usuarios);
    m.usuarios.buscarPorIdExterno = async (idExterno: string, tx?: Transacao) =>
      tx === undefined ? null : original(idExterno);
    const r = await m.obterUsuarioAtual.executar({ idExterno: "user_z", emailVerificado: "z@exemplo.test", requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
  });
});
