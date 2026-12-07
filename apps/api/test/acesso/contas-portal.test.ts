import { describe, expect, it } from "vitest";
import {
  CONTA_PORTAL_BLOQUEADA,
  CONTA_PORTAL_CONVIDADA,
  criarManipuladoresPortal,
} from "../../src/modules/acesso/index.js";
import { EMAIL_EMPRESA, criarMundoContasPortal } from "./mundo-contas-portal.js";

const REQ = "req-portal-1";

describe("acesso.contas_portal", () => {
  it("conta_bloqueada_negada_mesmo_com_login_valido", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    expect((await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ })).ok).toBe(true);
    const login = { idExterno: "user_portal_1", emailVerificado: EMAIL_EMPRESA, requestId: REQ };
    expect((await m.obterSessao.executar(login)).ok).toBe(true);

    expect((await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    const negada = await m.obterSessao.executar(login);
    expect(negada).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });

    expect((await m.liberar.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    expect((await m.obterSessao.executar(login)).ok).toBe(true);
  });

  it("conta_interna_nao_pode_ter_portal", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const interna = m.contas.cadastrar({ tipo: "INTERNA", nivelPortal: null });
    const r1 = await m.convidar.executar(ceo, { contaId: interna.id, email: EMAIL_EMPRESA, requestId: REQ });
    expect(r1).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO", detalhes: { campo: "contaId" } } });

    const semNivel = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: null });
    const r2 = await m.convidar.executar(ceo, { contaId: semNivel.id, email: EMAIL_EMPRESA, requestId: REQ });
    expect(r2).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "CONTA_SEM_NIVEL_PORTAL" } } });
    expect(m.outbox.eventos).toEqual([]);
  });

  it("nivel_vem_do_crm_nao_do_token", async () => {
    // A sessão não recebe nível nem conta de quem chama: sai do catálogo a cada chamada.
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    const login = { idExterno: "user_portal_2", emailVerificado: EMAIL_EMPRESA, requestId: REQ };
    const primeira = await m.obterSessao.executar(login);
    expect(primeira).toEqual({ ok: true, valor: { contaPortalId: expect.any(String), contaId: conta.id, nivel: "1_AGREGADO" } });

    m.contas.alterarNivel(conta.id, "2_LISTA");
    const segunda = await m.obterSessao.executar(login);
    expect(segunda).toEqual({ ok: true, valor: { contaPortalId: expect.any(String), contaId: conta.id, nivel: "2_LISTA" } });
  });

  it("primeiro_login_vincula_pelo_email_verificado", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "2_LISTA" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });

    const outroEmail = await m.obterSessao.executar({ idExterno: "user_x", emailVerificado: "outro@exemplo.test", requestId: REQ });
    expect(outroEmail).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    const semVerificado = await m.obterSessao.executar({ idExterno: "user_x", emailVerificado: null, requestId: REQ });
    expect(semVerificado).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    // Nada foi vinculado pelas tentativas recusadas.
    const antes = await m.contasPortal.buscarPorContaId(conta.id);
    expect(antes).toMatchObject({ estado: "CONVIDADA", idExterno: null });

    // E-mail verificado igual, com maiúsculas e espaços: vincula e passa a ATIVA.
    const vinculado = await m.obterSessao.executar({
      idExterno: "user_x",
      emailVerificado: "  Contato@Exemplo.test ",
      requestId: REQ,
    });
    expect(vinculado).toEqual({ ok: true, valor: { contaPortalId: expect.any(String), contaId: conta.id, nivel: "2_LISTA" } });
    expect(await m.contasPortal.buscarPorContaId(conta.id)).toMatchObject({ estado: "ATIVA", idExterno: "user_x" });
  });

  it("so_ceo_gerencia_contas_portal", async () => {
    const m = criarMundoContasPortal();
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    for (const perfil of ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"] as const) {
      const ator = await m.semear({ perfil });
      const convidar = await m.convidar.executar(ator, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
      const liberar = await m.liberar.executar(conta.id, { ator, requestId: REQ });
      const bloquear = await m.bloquear.executar(conta.id, { ator, requestId: REQ });
      const listar = await m.listar.executar(ator);
      for (const r of [convidar, liberar, bloquear, listar]) {
        expect(r).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
      }
    }
    expect(m.outbox.eventos).toEqual([]);
  });

  it("convidar_duas_vezes_da_conflito", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    expect((await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ })).ok).toBe(true);
    const segunda = await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    expect(segunda).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "CONTA_PORTAL_JA_EXISTE" } } });

    const convidadas = m.outbox.eventos.filter((e) => e.tipo === CONTA_PORTAL_CONVIDADA);
    expect(convidadas).toHaveLength(1);
    // O evento leva só o id da conta de portal.
    expect(Object.keys(convidadas[0]!.dados as object)).toEqual(["contaPortalId"]);
  });

  it("convite_sai_pelo_clerk_do_portal_e_so_depois_do_commit", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    // Nenhuma chamada ao provedor dentro do caso de uso: o convite sai pelo manipulador do outbox.
    expect(m.identidadePortal.chamadas).toEqual([]);
    const evento = m.outbox.eventos.find((e) => e.tipo === CONTA_PORTAL_CONVIDADA)!;
    await m.manipuladoresPortal[CONTA_PORTAL_CONVIDADA]!(evento);
    expect(m.identidadePortal.chamadas).toEqual([{ metodo: "convidar", argumento: EMAIL_EMPRESA }]);
    expect(m.identidadeCrm.chamadas).toEqual([]);
  });

  it("bloquear_revoga_sessoes_pelo_outbox", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    await m.obterSessao.executar({ idExterno: "user_portal_3", emailVerificado: EMAIL_EMPRESA, requestId: REQ });

    await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ });
    const evento = m.outbox.eventos.find((e) => e.tipo === CONTA_PORTAL_BLOQUEADA);
    expect(evento).toBeDefined();
    expect(Object.keys(evento!.dados as object)).toEqual(["contaPortalId"]);

    await m.manipuladoresPortal[CONTA_PORTAL_BLOQUEADA]!(evento!);
    // Espião: a revogação chega ao Clerk do portal, nunca ao do CRM.
    expect(m.identidadePortal.chamadas).toEqual([{ metodo: "revogarSessoes", argumento: "user_portal_3" }]);
    expect(m.identidadeCrm.chamadas).toEqual([]);
  });

  it("portal_sem_chave_convite_fica_para_nova_tentativa", async () => {
    // Sem o app Clerk do portal, o manipulador lança (o outbox tenta de novo) e não grava dado pessoal.
    const m = criarMundoContasPortal();
    const semPortal = criarManipuladoresPortal({ contasPortal: m.contasPortal, identidade: null });
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    const evento = m.outbox.eventos.find((e) => e.tipo === CONTA_PORTAL_CONVIDADA)!;
    const erro = await semPortal[CONTA_PORTAL_CONVIDADA]!(evento).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(erro).toBeInstanceOf(Error);
    expect(erro!.message).not.toContain(EMAIL_EMPRESA);
  });

  it("listar_mostra_so_email_mascarado", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    const lista = await m.listar.executar(ceo);
    expect(lista).toEqual({ ok: true, valor: [{ contaId: conta.id, estado: "CONVIDADA", emailMascarado: "c***@e***.test" }] });
  });

  it("auditoria_registra_conta_nao_pessoa", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    const contaPortal = await m.contasPortal.buscarPorContaId(conta.id);
    await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ });
    await m.liberar.executar(conta.id, { ator: ceo, requestId: REQ });

    const deConta = m.auditoria.registros.filter((r) => r.alvoTipo === "ContaPortal");
    expect(deConta.map((r) => r.acao)).toEqual([
      "portal.conta_convidada",
      "portal.conta_bloqueada",
      "portal.conta_liberada",
    ]);
    for (const r of deConta) expect(r.alvoId).toBe(contaPortal!.id);
    // Nenhum metadado nem texto de auditoria leva o e-mail da empresa.
    expect(JSON.stringify(m.auditoria.registros)).not.toContain(EMAIL_EMPRESA);
  });

  it("bloquear_e_liberar_repetidos_sao_idempotentes", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    expect((await m.liberar.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    expect((await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    expect((await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    expect(m.outbox.eventos.filter((e) => e.tipo === CONTA_PORTAL_BLOQUEADA)).toHaveLength(1);
  });

  // Revisão final (item 6): conta bloqueada antes de vincular volta a CONVIDADA sem idExterno; o
  // convite precisa sair de novo (o manipulador relê o estado e envia ao Clerk do portal).
  it("liberar_conta_nao_vinculada_reenvia_convite", async () => {
    const m = criarMundoContasPortal();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = m.contas.cadastrar({ tipo: "PARCEIRO", nivelPortal: "1_AGREGADO" });
    await m.convidar.executar(ceo, { contaId: conta.id, email: EMAIL_EMPRESA, requestId: REQ });
    expect((await m.bloquear.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);
    expect((await m.liberar.executar(conta.id, { ator: ceo, requestId: REQ })).ok).toBe(true);

    const convidadas = m.outbox.eventos.filter((e) => e.tipo === CONTA_PORTAL_CONVIDADA);
    expect(convidadas).toHaveLength(2);
    for (const evento of convidadas) await m.manipuladoresPortal[CONTA_PORTAL_CONVIDADA]!(evento);
    expect(m.identidadePortal.chamadas).toEqual([
      { metodo: "convidar", argumento: EMAIL_EMPRESA },
      { metodo: "convidar", argumento: EMAIL_EMPRESA },
    ]);
  });
});
