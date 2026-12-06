import { novoId, type Transacao } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { criarMundo, REQUEST_ID } from "./mundo.js";

const EMAIL_SECRETO = "pessoa.sigilosa@exemplo.test";
const NOME_SECRETO = "Fulana Sigilosa de Tal";

function semPii(texto: string): void {
  expect(texto.toLowerCase()).not.toContain("sigilosa");
  expect(texto).not.toContain("@");
}

describe("acesso.gestao-usuarios", () => {
  it("convite_email_duplicado_conflito", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    await m.semear({ perfil: "ATENDENTE", email: "dup@exemplo.test" });
    const r = await m.convidarUsuario.executar(ceo, {
      email: "  DUP@Exemplo.Test ",
      nome: "Outro",
      perfil: "ATENDENTE",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe("CONFLITO");
      semPii(JSON.stringify(r.erro));
    }
    expect(m.outbox.eventos).toHaveLength(0);
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("convite_valida_entrada", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const base = { email: "ok@exemplo.test", nome: "Ok", perfil: "ATENDENTE" as const, requestId: "r" };
    for (const ruim of [
      { ...base, email: "sem-arroba" },
      { ...base, nome: "   " },
      { ...base, perfil: "ROOT" as never },
      { ...base, perfil: "GESTOR_PARCEIRO" as const, contas: ["nao-e-uuid" as never] },
    ]) {
      const r = await m.convidarUsuario.executar(ceo, ruim);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("VALIDACAO");
    }
  });

  it("convite_cria_convidado_normalizado_com_contas", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const conta = novoId();
    m.contasExistentes.add(conta);
    const r = await m.convidarUsuario.executar(ceo, {
      email: " Gestor@Exemplo.TEST ",
      nome: " Gestor ",
      perfil: "GESTOR_PARCEIRO",
      contas: [conta, conta],
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.email).toBe("gestor@exemplo.test");
    expect(r.valor.nome).toBe("Gestor");
    expect(r.valor.estado).toBe("CONVIDADO");
    expect(r.valor.idExterno).toBeNull();
    expect(r.valor.contasNaCarteira).toEqual([conta]);
  });

  it("convite_dispara_identidade_so_apos_commit", async () => {
    // falha na gravação: nenhum evento, nenhum registro, nenhum usuário
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const salvarOriginal = m.usuarios.salvar.bind(m.usuarios);
    m.usuarios.salvar = async () => {
      throw new Error("banco indisponivel");
    };
    await expect(
      m.convidarUsuario.executar(ceo, {
        email: EMAIL_SECRETO,
        nome: NOME_SECRETO,
        perfil: "ATENDENTE",
        requestId: REQUEST_ID,
      }),
    ).rejects.toThrow("banco indisponivel");
    expect(m.outbox.eventos).toHaveLength(0);
    expect(m.auditoria.registros).toHaveLength(0);
    expect(m.identidade.chamadas).toHaveLength(0);
    m.usuarios.salvar = salvarOriginal;

    // falha depois de gravar (na auditoria): o usuário gravado é desfeito e não há evento
    m.auditoria.registrar = async () => {
      throw new Error("auditoria fora");
    };
    await expect(
      m.convidarUsuario.executar(ceo, {
        email: EMAIL_SECRETO,
        nome: NOME_SECRETO,
        perfil: "ATENDENTE",
        requestId: REQUEST_ID,
      }),
    ).rejects.toThrow("auditoria fora");
    expect(await m.usuarios.buscarPorEmail(EMAIL_SECRETO)).toBeNull();
    expect(m.outbox.eventos).toHaveLength(0);
  });

  it("convite_ok_registra_evento_sem_dado_pessoal_e_manipulador_chama_identidade", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const r = await m.convidarUsuario.executar(ceo, {
      email: EMAIL_SECRETO,
      nome: NOME_SECRETO,
      perfil: "ATENDENTE",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(m.outbox.eventos).toHaveLength(1);
    const evento = m.outbox.eventos[0]!;
    expect(evento.tipo).toBe("UsuarioConvidado");
    expect(evento.dados).toEqual({ usuarioId: r.valor.id });
    semPii(JSON.stringify(evento));
    expect(m.identidade.chamadas).toHaveLength(0);

    await m.manipuladores["UsuarioConvidado"]!(evento);
    expect(m.identidade.chamadas).toEqual([{ metodo: "convidar", argumento: EMAIL_SECRETO }]);
  });

  it("sem_fire_and_forget", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE", idExterno: "user_alvo" });
    await m.semear({ perfil: "CEO" }); // segundo CEO, para permitir mexer no perfil

    // nenhum caso de uso toca a porta Identidade em `executar`
    const convite = await m.convidarUsuario.executar(ceo, {
      email: "novo@exemplo.test",
      nome: "Novo",
      perfil: "ATENDENTE",
      requestId: REQUEST_ID,
    });
    expect(convite.ok).toBe(true);
    expect((await m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "GESTOR_AFILIADOS", requestId: REQUEST_ID })).ok).toBe(true);
    expect((await m.desativarUsuario.executar(ceo, { usuarioId: alvo.id, requestId: REQUEST_ID })).ok).toBe(true);
    const vazio = criarMundo();
    expect((await vazio.criarPrimeiroCeo.executar({ email: "a@exemplo.test", nome: "A", requestId: REQUEST_ID })).ok).toBe(true);
    const pendente = await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null, email: "p@exemplo.test" });
    expect((await m.obterUsuarioAtual.executar({ idExterno: "user_p", emailVerificado: pendente.email, requestId: REQUEST_ID })).ok).toBe(true);

    expect(m.identidade.chamadas).toHaveLength(0);
    expect(vazio.identidade.chamadas).toHaveLength(0);

    // só os manipuladores do outbox falam com a identidade
    for (const evento of m.outbox.eventos) await m.manipuladores[evento.tipo]!(evento);
    expect(m.identidade.chamadas.map((c) => c.metodo).sort()).toEqual(["convidar", "revogarSessoes"]);
    expect(m.identidade.chamadas).toContainEqual({ metodo: "revogarSessoes", argumento: "user_alvo" });
  });

  it("alterar_perfil_troca_perfil_e_contas", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const conta = novoId();
    m.contasExistentes.add(conta);
    const r = await m.alterarPerfil.executar(ceo, {
      usuarioId: alvo.id,
      perfil: "GESTOR_PARCEIRO",
      contas: [conta],
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    const salvo = await m.usuarios.buscarPorId(alvo.id);
    expect(salvo?.perfil).toBe("GESTOR_PARCEIRO");
    expect(salvo?.contasNaCarteira).toEqual([conta]);

    // perfil sem carteira zera as contas
    await m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "ATENDENTE", contas: [conta], requestId: REQUEST_ID });
    expect((await m.usuarios.buscarPorId(alvo.id))?.contasNaCarteira).toEqual([]);
  });

  it("conta_interna_na_carteira_recusada_nos_tres_caminhos", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const interna = novoId();
    m.contasInternas.add(interna);
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const gestor = await m.semear({ perfil: "GESTOR_PARCEIRO" });
    const antes = m.auditoria.registros.length;

    const convite = await m.convidarUsuario.executar(ceo, {
      email: "interna@exemplo.test",
      nome: "Gestor",
      perfil: "GESTOR_PARCEIRO",
      contas: [interna],
      requestId: REQUEST_ID,
    });
    const perfil = await m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "GESTOR_PARCEIRO", contas: [interna], requestId: REQUEST_ID });
    const contas = await m.alterarContas.executar(ceo, { usuarioId: gestor.id, contas: [interna], requestId: REQUEST_ID });

    for (const r of [convite, perfil, contas]) {
      expect(!r.ok && r.erro.codigo).toBe("VALIDACAO");
      expect(!r.ok && r.erro.detalhes).toEqual({ campo: "contas" });
      expect(!r.ok && r.erro.mensagem).toMatch(/parceiro/i);
    }
    expect(await m.usuarios.buscarPorEmail("interna@exemplo.test")).toBeNull();
    expect((await m.usuarios.buscarPorId(alvo.id))?.perfil).toBe("ATENDENTE");
    expect((await m.usuarios.buscarPorId(gestor.id))?.contasNaCarteira).toEqual([]);
    expect(m.auditoria.registros).toHaveLength(antes);
    expect(m.outbox.eventos).toHaveLength(0);
  });

  it("conta_inexistente_recusada_no_convite_e_na_troca_de_perfil", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const convite = await m.convidarUsuario.executar(ceo, {
      email: "fantasma@exemplo.test",
      nome: "Gestor",
      perfil: "GESTOR_PARCEIRO",
      contas: [novoId()],
      requestId: REQUEST_ID,
    });
    const perfil = await m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "GESTOR_PARCEIRO", contas: [novoId()], requestId: REQUEST_ID });
    for (const r of [convite, perfil]) {
      expect(!r.ok && r.erro.codigo).toBe("VALIDACAO");
      expect(!r.ok && r.erro.detalhes).toEqual({ campo: "contas" });
      expect(!r.ok && r.erro.mensagem).toMatch(/não encontrada/i);
    }
    expect(await m.usuarios.buscarPorEmail("fantasma@exemplo.test")).toBeNull();
    expect((await m.usuarios.buscarPorId(alvo.id))?.perfil).toBe("ATENDENTE");
  });

  it("troca_de_perfil_audita_as_contas_da_carteira", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const conta = novoId();
    m.contasExistentes.add(conta);
    await m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "GESTOR_PARCEIRO", contas: [conta], requestId: REQUEST_ID });
    expect(m.auditoria.registros.at(-1)?.metadados).toMatchObject({ contasAnteriores: "", contasNovas: conta });
  });

  it("alterar_e_desativar_exigem_permissao_e_usuario_existente", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const atendente = await m.semear({ perfil: "ATENDENTE" });
    const a = await m.alterarPerfil.executar(atendente, { usuarioId: ceo.id, perfil: "ATENDENTE", requestId: "r" });
    expect(!a.ok && a.erro.codigo).toBe("SEM_PERMISSAO");
    const d = await m.desativarUsuario.executar(atendente, { usuarioId: ceo.id, requestId: "r" });
    expect(!d.ok && d.erro.codigo).toBe("SEM_PERMISSAO");
    const inexistente = await m.desativarUsuario.executar(ceo, { usuarioId: novoId(), requestId: "r" });
    expect(!inexistente.ok && inexistente.erro.codigo).toBe("NAO_ENCONTRADO");
    const jaInativo = await m.semear({ perfil: "ATENDENTE", estado: "INATIVO" });
    const dj = await m.desativarUsuario.executar(ceo, { usuarioId: jaInativo.id, requestId: "r" });
    expect(!dj.ok && dj.erro.codigo).toBe("CONFLITO");
  });

  it("ator_inativo_nao_age", async () => {
    const m = criarMundo();
    const ceoInativo = await m.semear({ perfil: "CEO", estado: "INATIVO" });
    await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const r = await m.desativarUsuario.executar(ceoInativo, { usuarioId: alvo.id, requestId: "r" });
    expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("desativar_emite_evento_e_manipulador_revoga_sessoes", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE", idExterno: "user_alvo" });
    const r = await m.desativarUsuario.executar(ceo, { usuarioId: alvo.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
    expect((await m.usuarios.buscarPorId(alvo.id))?.estado).toBe("INATIVO");
    const evento = m.outbox.eventos[0]!;
    expect(evento.tipo).toBe("UsuarioDesativado");
    expect(evento.dados).toEqual({ usuarioId: alvo.id });
    expect(m.identidade.chamadas).toHaveLength(0);
    await m.manipuladores["UsuarioDesativado"]!(evento);
    expect(m.identidade.chamadas).toEqual([{ metodo: "revogarSessoes", argumento: "user_alvo" }]);
  });

  it("manipuladores_ignoram_usuario_que_mudou_ou_sumiu", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const convidado = await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null });
    const semIdExterno = await m.desativarUsuario.executar(ceo, { usuarioId: convidado.id, requestId: "r" });
    expect(semIdExterno.ok).toBe(true);
    // desativado sem idExterno: nada a revogar
    await m.manipuladores["UsuarioDesativado"]!(m.outbox.eventos[0]!);
    // convite de usuário que já foi desativado ou não existe: nada a convidar
    await m.manipuladores["UsuarioConvidado"]!({ id: novoId(), tipo: "UsuarioConvidado", versao: 1, ocorridoEm: new Date(), dados: { usuarioId: novoId() } });
    await m.manipuladores["UsuarioConvidado"]!({ id: novoId(), tipo: "UsuarioConvidado", versao: 1, ocorridoEm: new Date(), dados: { usuarioId: convidado.id } });
    expect(m.identidade.chamadas).toHaveLength(0);
  });

  it("nao_remove_ultimo_ceo", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    await m.semear({ perfil: "CEO", estado: "INATIVO" }); // CEO inativo não conta
    await m.semear({ perfil: "ATENDENTE" });

    const d = await m.desativarUsuario.executar(ceo, { usuarioId: ceo.id, requestId: REQUEST_ID });
    expect(!d.ok && d.erro.codigo).toBe("CONFLITO");
    const a = await m.alterarPerfil.executar(ceo, { usuarioId: ceo.id, perfil: "GESTOR_AFILIADOS", requestId: REQUEST_ID });
    expect(!a.ok && a.erro.codigo).toBe("CONFLITO");
    expect((await m.usuarios.buscarPorId(ceo.id))?.estado).toBe("ATIVO");
    expect((await m.usuarios.buscarPorId(ceo.id))?.perfil).toBe("CEO");
    expect(m.outbox.eventos).toHaveLength(0);
    expect(m.auditoria.registros).toHaveLength(0);

    // com um segundo CEO ativo, rebaixar um deles é permitido; o que sobrou fica protegido
    const outro = await m.semear({ perfil: "CEO" });
    expect((await m.alterarPerfil.executar(ceo, { usuarioId: outro.id, perfil: "ATENDENTE", requestId: REQUEST_ID })).ok).toBe(true);
    const de = await m.desativarUsuario.executar(ceo, { usuarioId: ceo.id, requestId: REQUEST_ID });
    expect(!de.ok && de.erro.codigo).toBe("CONFLITO");
  });

  it("primeiro_ceo_so_quando_nao_ha_usuarios", async () => {
    const m = criarMundo();
    const r = await m.criarPrimeiroCeo.executar({ email: " Ceo@Exemplo.Test", nome: "Chefe", requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.perfil).toBe("CEO");
    expect(r.valor.estado).toBe("CONVIDADO");
    expect(r.valor.email).toBe("ceo@exemplo.test");
    // o Clerk é só por convite: sai exatamente um UsuarioConvidado, só com o usuarioId
    expect(m.outbox.eventos).toHaveLength(1);
    expect(m.outbox.eventos[0]?.tipo).toBe("UsuarioConvidado");
    expect(m.outbox.eventos[0]?.dados).toEqual({ usuarioId: r.valor.id });
    expect(m.identidade.chamadas).toHaveLength(0);
    const segundo = await m.criarPrimeiroCeo.executar({ email: "outro@exemplo.test", nome: "Outro", requestId: REQUEST_ID });
    expect(!segundo.ok && segundo.erro.codigo).toBe("CONFLITO");
    // o CEO criado vira ativo pelo primeiro login com e-mail verificado
    const login = await m.obterUsuarioAtual.executar({ idExterno: "user_ceo", emailVerificado: "ceo@exemplo.test", requestId: REQUEST_ID });
    expect(login.ok && login.valor.estado).toBe("ATIVO");
  });

  it("convite_concorrente_com_o_mesmo_email_vira_conflito", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    // simula a corrida: a checagem prévia não vê o outro convite, o índice único barra na gravação
    m.usuarios.buscarPorEmail = async () => null;
    await m.semear({ perfil: "ATENDENTE", email: "corrida@exemplo.test" });
    const r = await m.convidarUsuario.executar(ceo, { email: "corrida@exemplo.test", nome: "X", perfil: "ATENDENTE", requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
    expect(m.outbox.eventos).toHaveLength(0);
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("casos_de_uso_pedem_a_trava_de_administracao", async () => {
    const m = criarMundo();
    let travas = 0;
    const original = m.usuarios.travarAdministracao.bind(m.usuarios);
    m.usuarios.travarAdministracao = async () => {
      travas += 1;
      await original();
    };
    const medir = async (fn: () => Promise<unknown>): Promise<number> => {
      const antes = travas;
      await fn();
      return travas - antes;
    };
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "ATENDENTE" });
    const pendente = await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null, email: "p@exemplo.test" });
    expect(await medir(() => m.alterarPerfil.executar(ceo, { usuarioId: alvo.id, perfil: "ATENDENTE", requestId: "r" }))).toBe(1);
    expect(await medir(() => m.desativarUsuario.executar(ceo, { usuarioId: alvo.id, requestId: "r" }))).toBe(1);
    expect(await medir(() => m.obterUsuarioAtual.executar({ idExterno: "user_p", emailVerificado: pendente.email, requestId: "r" }))).toBe(1);
    expect(await medir(() => criarMundo().criarPrimeiroCeo.executar({ email: "a@exemplo.test", nome: "A", requestId: "r" }))).toBe(0); // outro mundo, outro spy
    expect(await medir(() => m.criarPrimeiroCeo.executar({ email: "b@exemplo.test", nome: "B", requestId: "r" }))).toBe(1);
  });

  it("vinculo_nega_se_o_convidado_mudou_entre_a_leitura_e_a_gravacao", async () => {
    const m = criarMundo();
    const c = await m.semear({ perfil: "ATENDENTE", estado: "CONVIDADO", idExterno: null, email: "c@exemplo.test" });
    const original = m.usuarios.buscarPorEmail.bind(m.usuarios);
    m.usuarios.buscarPorEmail = async (email: string, tx?: Transacao) => {
      const lido = await original(email);
      if (tx === undefined) return lido; // o pré-filtro fora da transação passa (ainda é CONVIDADO)
      // depois da leitura sob a trava, outra transação desativa o convidado
      await m.semear({ perfil: "ATENDENTE", estado: "INATIVO", idExterno: null, email: "outro@exemplo.test" });
      const inativo = { ...c, estado: "INATIVO" as const };
      await m.uow.executar(async (t) => {
        await m.usuarios.salvar(t, inativo);
        return { ok: true as const, valor: null };
      });
      return lido;
    };
    const r = await m.obterUsuarioAtual.executar({ idExterno: "user_c", emailVerificado: "c@exemplo.test", requestId: "r" });
    expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
    expect((await m.usuarios.buscarPorId(c.id))?.estado).toBe("INATIVO");
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("toda_alteracao_auditada", async () => {
    const m = criarMundo();
    const vazio = await m.criarPrimeiroCeo.executar({ email: EMAIL_SECRETO, nome: NOME_SECRETO, requestId: REQUEST_ID });
    // m já está com 1 usuário (o CEO criado): vincular, convidar, alterar, desativar
    expect(vazio.ok).toBe(true);
    expect(m.auditoria.registros.map((x) => x.acao)).toEqual(["usuario.primeiro_ceo_criado"]);
    expect(m.auditoria.registros[0]?.atorId).toBe("sistema");

    const login = await m.obterUsuarioAtual.executar({ idExterno: "user_ceo", emailVerificado: EMAIL_SECRETO, requestId: REQUEST_ID });
    expect(login.ok).toBe(true);
    if (!login.ok) return;
    const ceo = login.valor;

    const conv = await m.convidarUsuario.executar(ceo, { email: "novo@exemplo.test", nome: NOME_SECRETO, perfil: "ATENDENTE", requestId: REQUEST_ID });
    expect(conv.ok).toBe(true);
    if (!conv.ok) return;
    const alt = await m.alterarPerfil.executar(ceo, { usuarioId: conv.valor.id, perfil: "GESTOR_AFILIADOS", requestId: REQUEST_ID });
    expect(alt.ok).toBe(true);
    const des = await m.desativarUsuario.executar(ceo, { usuarioId: conv.valor.id, requestId: REQUEST_ID });
    expect(des.ok).toBe(true);

    const registros = m.auditoria.registros;
    expect(registros.map((x) => x.acao)).toEqual([
      "usuario.primeiro_ceo_criado",
      "usuario.vinculado",
      "usuario.convidado",
      "usuario.perfil_alterado",
      "usuario.desativado",
    ]);
    for (const reg of registros) {
      expect(reg.alvoTipo).toBe("usuario");
      expect(reg.requestId).toBe(REQUEST_ID);
      expect(reg.ocorridoEm).toEqual(m.relogio.agora());
      semPii(JSON.stringify(reg));
    }
    expect(registros[3]?.metadados).toEqual({ perfilAnterior: "ATENDENTE", perfilNovo: "GESTOR_AFILIADOS" });
    expect(registros[3]?.atorId).toBe(ceo.id);

    // falha não deixa registro
    const antes = m.auditoria.registros.length;
    const falhou = await m.uow.executar(async (tx) => {
      await m.auditoria.registrar(tx, { atorId: ceo.id, acao: "x", alvoTipo: "usuario", alvoId: ceo.id, requestId: "r" });
      return { ok: false as const, erro: { codigo: "CONFLITO" as const, mensagem: "x" } };
    });
    expect(falhou.ok).toBe(false);
    expect(m.auditoria.registros).toHaveLength(antes);
  });
});
