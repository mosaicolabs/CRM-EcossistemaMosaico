import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import type { Perfil } from "../../src/modules/acesso/index.js";
import { FILA_RESERVA_ID } from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento, PRAZO_30_MIN, REQUEST_ID, SEG_A_SEX_8_18 } from "./mundo.js";

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
/** Quinta 03/12/2026 20h em São Paulo (fora do expediente de exemplo). */
const QUI_20H = new Date("2026-12-03T23:00:00.000Z");

async function mundoComCeo() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  return { m, ceo };
}

/** Atendente ATIVO com horário (EXEMPLO FICTÍCIO 8h–18h seg–sex) e interruptor ligado. */
async function atendentePronto(m: ReturnType<typeof criarMundoAtendimento>, ceo: Awaited<ReturnType<typeof m.acesso.semear>>, perfil: Perfil = "ATENDENTE", contas: Id[] = []) {
  const u = await m.acesso.semear({ perfil, contas });
  const h = await m.atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
  if (!h.ok) throw new Error(h.erro.mensagem);
  const d = await m.atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
  if (!d.ok) throw new Error(d.erro.mensagem);
  return u;
}

const ids = (us: { id: Id }[]) => us.map((u) => u.id);

describe("atendimento.filas (T1.2)", () => {
  it("indisponivel_por_interruptor", async () => {
    const { m, ceo } = await mundoComCeo();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const { filaId } = await m.filaPronta(ceo, { membros: [a, b] });
    expect(ids(await m.filas.atendentesDisponiveis(filaId, QUI_10H))).toEqual([a.id, b.id]);

    const desligar = await m.atendentes.alterarDisponibilidade(a, { disponivel: false, requestId: REQUEST_ID });
    expect(desligar.ok).toBe(true);
    expect(ids(await m.filas.atendentesDisponiveis(filaId, QUI_10H))).toEqual([b.id]);
  });

  it("indisponivel_fora_do_horario_dele", async () => {
    const { m, ceo } = await mundoComCeo();
    const a = await atendentePronto(m, ceo);
    // B trabalha só à noite (EXEMPLO FICTÍCIO: 19h–23h de quinta).
    const b = await atendentePronto(m, ceo);
    await m.atendentes.definirHorarioTrabalho(ceo, {
      usuarioId: b.id,
      intervalos: [{ dia: 4, inicio: 19 * 60, fim: 23 * 60 }],
      requestId: REQUEST_ID,
    });
    const { filaId } = await m.filaPronta(ceo, { membros: [a, b] });
    expect(ids(await m.filas.atendentesDisponiveis(filaId, QUI_10H))).toEqual([a.id]);
    expect(ids(await m.filas.atendentesDisponiveis(filaId, QUI_20H))).toEqual([b.id]);
  });

  it("atendente_sem_horario_de_trabalho_nunca_esta_disponivel", async () => {
    const { m, ceo } = await mundoComCeo();
    const u = await m.acesso.semear({ perfil: "ATENDENTE" });
    await m.atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
    const { filaId } = await m.filaPronta(ceo, { membros: [u] });
    expect(await m.filas.atendentesDisponiveis(filaId, QUI_10H)).toEqual([]);
    // E não conta como responsável ativo: não teria como receber leads (D4, sem padrão).
    expect(await m.filas.temResponsavelAtivo(filaId)).toBe(false);
  });

  it("usuario_desativado_sai_do_rodizio", async () => {
    const { m, ceo } = await mundoComCeo();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const { filaId } = await m.filaPronta(ceo, { membros: [a, b] });
    const r = await m.acesso.desativarUsuario.executar(ceo, { usuarioId: a.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
    expect(ids(await m.filas.atendentesDisponiveis(filaId, QUI_10H))).toEqual([b.id]);

    await m.acesso.desativarUsuario.executar(ceo, { usuarioId: b.id, requestId: REQUEST_ID });
    expect(await m.filas.atendentesDisponiveis(filaId, QUI_10H)).toEqual([]);
    expect(await m.filas.temResponsavelAtivo(filaId)).toBe(false);
  });

  it("fila_sem_prazo_nao_ativa", async () => {
    const { m, ceo } = await mundoComCeo();
    const f = await m.gerenciarFilas.criar(ceo, { nome: "Empresas", jornada: "EMPRESA", contas: [m.novaConta()], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    expect(f.valor.prazoPrimeiroContatoMin).toBeNull();
    await m.gerenciarFilas.definirHorario(ceo, { filaId: f.valor.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    const r = await m.gerenciarFilas.ativar(ceo, { filaId: f.valor.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe("CONFLITO");
      expect(r.erro.detalhes).toEqual({ campo: "prazoPrimeiroContatoMin", motivo: "FILA_SEM_PRAZO" });
    }
    await m.gerenciarFilas.definirPrazo(ceo, { filaId: f.valor.id, minutos: PRAZO_30_MIN, requestId: REQUEST_ID });
    const ok = await m.gerenciarFilas.ativar(ceo, { filaId: f.valor.id, requestId: REQUEST_ID });
    expect(ok.ok && ok.valor.estado).toBe("ATIVA");
  });

  it("fila_sem_horario_nao_ativa", async () => {
    const { m, ceo } = await mundoComCeo();
    const f = await m.gerenciarFilas.criar(ceo, { nome: "Afiliados", jornada: "AFILIADO", contas: [m.novaConta()], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    expect(f.valor.horario).toBeNull();
    expect(f.valor.estado).toBe("INATIVA");
    await m.gerenciarFilas.definirPrazo(ceo, { filaId: f.valor.id, minutos: PRAZO_30_MIN, requestId: REQUEST_ID });
    const r = await m.gerenciarFilas.ativar(ceo, { filaId: f.valor.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe("CONFLITO");
      expect(r.erro.detalhes).toEqual({ campo: "horario", motivo: "FILA_SEM_HORARIO" });
    }
    // Fila inativa não oferece ninguém nem conta como responsável ativo.
    const a = await atendentePronto(m, ceo);
    await m.gerenciarFilas.adicionarMembro(ceo, { filaId: f.valor.id, usuarioId: a.id, requestId: REQUEST_ID });
    expect(await m.filas.atendentesDisponiveis(f.valor.id, QUI_10H)).toEqual([]);
    expect(await m.filas.temResponsavelAtivo(f.valor.id)).toBe(false);
  });

  it("prazo_e_horario_sem_padrao_e_validados", async () => {
    const { m, ceo } = await mundoComCeo();
    const f = await m.gerenciarFilas.criar(ceo, { nome: "X", jornada: "EMPRESA", contas: [m.novaConta()], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    for (const minutos of [0, -5, 1.5, 10081]) {
      const r = await m.gerenciarFilas.definirPrazo(ceo, { filaId: f.valor.id, minutos, requestId: REQUEST_ID });
      expect(!r.ok && r.erro.codigo).toBe("VALIDACAO");
    }
    const h = await m.gerenciarFilas.definirHorario(ceo, { filaId: f.valor.id, intervalos: [], requestId: REQUEST_ID });
    expect(!h.ok && h.erro.codigo).toBe("VALIDACAO");
    const novo = await m.atendentes.consultarProprio(await m.acesso.semear({ perfil: "ATENDENTE" }));
    expect(novo.ok && novo.valor).toMatchObject({ disponivel: false, horarioTrabalho: null });
  });

  it("tem_responsavel_ativo_confere_jornada_e_conta_da_chave", async () => {
    const { m, ceo } = await mundoComCeo();
    const a = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { jornada: "EMPRESA", membros: [a] });
    const conta = contas[0]!;
    expect(await m.filas.temResponsavelAtivo(filaId, { jornada: "EMPRESA", contaId: conta })).toBe(true);
    expect(await m.filas.temResponsavelAtivo(filaId, { jornada: "AFILIADO", contaId: conta })).toBe(false);
    expect(await m.filas.temResponsavelAtivo(filaId, { jornada: "EMPRESA", contaId: novoId() })).toBe(false);
    expect(await m.filas.temResponsavelAtivo(novoId())).toBe(false);
    // O interruptor desligado num momento não tira a fila de operação.
    await m.atendentes.alterarDisponibilidade(a, { disponivel: false, requestId: REQUEST_ID });
    expect(await m.filas.temResponsavelAtivo(filaId, { jornada: "EMPRESA", contaId: conta })).toBe(true);
    // Fila sem ninguém na carteira: não.
    const vazia = await m.filaPronta(ceo, { jornada: "EMPRESA", contas: [conta] });
    expect(await m.filas.temResponsavelAtivo(vazia.filaId, { jornada: "EMPRESA", contaId: conta })).toBe(false);
  });

  it("gestor_parceiro_so_entra_em_fila_das_contas_da_carteira_dele", async () => {
    const { m, ceo } = await mundoComCeo();
    const dentro = m.novaConta();
    const fora = m.novaConta();
    const gestor = await atendentePronto(m, ceo, "GESTOR_PARCEIRO", [dentro]);
    const filaFora = await m.filaPronta(ceo, { jornada: "COMPRADOR_PARCEIRO", contas: [dentro, fora] });
    const r = await m.gerenciarFilas.adicionarMembro(ceo, { filaId: filaFora.filaId, usuarioId: gestor.id, requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");

    const filaDentro = await m.filaPronta(ceo, { jornada: "COMPRADOR_PARCEIRO", contas: [dentro], membros: [gestor] });
    expect(ids(await m.filas.atendentesDisponiveis(filaDentro.filaId, QUI_10H))).toEqual([gestor.id]);
    // Se o CEO tirar a conta da carteira do gestor, ele sai do rodízio daquela fila.
    await m.acesso.alterarPerfil.executar(ceo, { usuarioId: gestor.id, perfil: "GESTOR_PARCEIRO", contas: [], requestId: REQUEST_ID });
    expect(await m.filas.atendentesDisponiveis(filaDentro.filaId, QUI_10H)).toEqual([]);
  });

  it("so_ceo_configura_filas_e_horarios", async () => {
    const { m, ceo } = await mundoComCeo();
    const { filaId } = await m.filaPronta(ceo);
    const alvo = await m.acesso.semear({ perfil: "ATENDENTE" });
    const atores = [
      await m.acesso.semear({ perfil: "ATENDENTE" }),
      await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" }),
      await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [m.novaConta()] }),
      await m.acesso.semear({ perfil: "CEO", estado: "INATIVO" }),
    ];
    for (const ator of atores) {
      const tentativas = [
        await m.gerenciarFilas.listar(ator, { limite: 20, deslocamento: 0 }),
        await m.gerenciarFilas.criar(ator, { nome: "Y", jornada: "EMPRESA", contas: [m.novaConta()], requestId: REQUEST_ID }),
        await m.gerenciarFilas.alterar(ator, { filaId, nome: "Z", requestId: REQUEST_ID }),
        await m.gerenciarFilas.definirHorario(ator, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
        await m.gerenciarFilas.definirPrazo(ator, { filaId, minutos: 10, requestId: REQUEST_ID }),
        await m.gerenciarFilas.ativar(ator, { filaId, requestId: REQUEST_ID }),
        await m.gerenciarFilas.desativar(ator, { filaId, requestId: REQUEST_ID }),
        await m.gerenciarFilas.listarMembros(ator, { filaId }),
        await m.gerenciarFilas.adicionarMembro(ator, { filaId, usuarioId: alvo.id, requestId: REQUEST_ID }),
        await m.gerenciarFilas.removerMembro(ator, { filaId, usuarioId: alvo.id, requestId: REQUEST_ID }),
        await m.atendentes.definirHorarioTrabalho(ator, { usuarioId: alvo.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
        await m.atendentes.consultar(ator, { usuarioId: alvo.id }),
      ];
      for (const t of tentativas) expect(!t.ok && t.erro.codigo).toBe("SEM_PERMISSAO");
    }
    // Ator sem forma de usuário do `acesso` também é negado (falha fechada).
    const r = await m.gerenciarFilas.listar({ id: novoId() }, { limite: 20, deslocamento: 0 });
    expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("atendente_so_liga_o_proprio_interruptor", async () => {
    const { m } = await mundoComCeo();
    const a = await m.acesso.semear({ perfil: "ATENDENTE" });
    const r = await m.atendentes.alterarDisponibilidade(a, { disponivel: true, requestId: REQUEST_ID });
    expect(r.ok && r.valor).toMatchObject({ usuarioId: a.id, disponivel: true });
    // A auditoria registra a troca sem dado pessoal.
    const reg = m.acesso.auditoria.registros.at(-1);
    expect(reg).toMatchObject({ acao: "atendimento.disponibilidade_alterada", alvoId: a.id, metadados: { disponivel: "true" } });
    // Usuário inativo não mexe no interruptor.
    const inativo = await m.acesso.semear({ perfil: "ATENDENTE", estado: "INATIVO" });
    const negado = await m.atendentes.alterarDisponibilidade(inativo, { disponivel: true, requestId: REQUEST_ID });
    expect(!negado.ok && negado.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("carteira_recusa_membro_repetido_inexistente_ou_inativo", async () => {
    const { m, ceo } = await mundoComCeo();
    const a = await atendentePronto(m, ceo);
    const { filaId } = await m.filaPronta(ceo, { membros: [a] });
    const repetido = await m.gerenciarFilas.adicionarMembro(ceo, { filaId, usuarioId: a.id, requestId: REQUEST_ID });
    expect(!repetido.ok && repetido.erro.codigo).toBe("CONFLITO");
    const inexistente = await m.gerenciarFilas.adicionarMembro(ceo, { filaId, usuarioId: novoId(), requestId: REQUEST_ID });
    expect(!inexistente.ok && inexistente.erro.codigo).toBe("NAO_ENCONTRADO");
    const inativo = await m.acesso.semear({ perfil: "ATENDENTE", estado: "INATIVO" });
    const r = await m.gerenciarFilas.adicionarMembro(ceo, { filaId, usuarioId: inativo.id, requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
    const membros = await m.gerenciarFilas.listarMembros(ceo, { filaId });
    expect(membros.ok && membros.valor.map((x) => x.usuarioId)).toEqual([a.id]);
    const sai = await m.gerenciarFilas.removerMembro(ceo, { filaId, usuarioId: a.id, requestId: REQUEST_ID });
    expect(sai.ok).toBe(true);
    const deNovo = await m.gerenciarFilas.removerMembro(ceo, { filaId, usuarioId: a.id, requestId: REQUEST_ID });
    expect(!deNovo.ok && deNovo.erro.codigo).toBe("NAO_ENCONTRADO");
  });

  it("fila_ativa_nao_troca_contas_e_nome_repetido_conflita", async () => {
    const { m, ceo } = await mundoComCeo();
    const { filaId } = await m.filaPronta(ceo);
    const r = await m.gerenciarFilas.alterar(ceo, { filaId, contas: [m.novaConta()], requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
    const conta = await m.gerenciarFilas.criar(ceo, { nome: "Nova", jornada: "EMPRESA", contas: [novoId()], requestId: REQUEST_ID });
    expect(!conta.ok && conta.erro.codigo).toBe("NAO_ENCONTRADO");
    const a = await m.gerenciarFilas.criar(ceo, { nome: "Mesma", jornada: "EMPRESA", contas: [m.novaConta()], requestId: REQUEST_ID });
    expect(a.ok).toBe(true);
    const b = await m.gerenciarFilas.criar(ceo, { nome: "Mesma", jornada: "AFILIADO", contas: [m.novaConta()], requestId: REQUEST_ID });
    expect(!b.ok && b.erro.codigo).toBe("CONFLITO");
  });

  it("trocar_contas_de_fila_com_chave_ativa_da_conta_removida_conflita", async () => {
    const { m, ceo } = await mundoComCeo();
    const { filaId, contas } = await m.filaPronta(ceo);
    const [contaX] = contas as [Id];
    const contaY = m.novaConta();
    // Uma chave ATIVA da conta X aponta para a fila (ativada quando a fila atendia X).
    m.chaves.ativar(filaId, { jornada: "EMPRESA", contaId: contaX });

    // O contorno: desativar → trocar as contas → reativar.
    expect((await m.gerenciarFilas.desativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    const troca = await m.gerenciarFilas.alterar(ceo, { filaId, contas: [contaY], requestId: REQUEST_ID });
    expect(!troca.ok && troca.erro.codigo).toBe("CONFLITO");
    expect(!troca.ok && troca.erro.detalhes).toEqual({ campo: "contas", motivo: "FILA_PERDERIA_CHAVE_ATIVA" });
    expect((await m.gerenciarFilas.ativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    expect((await m.filas.buscar(filaId))?.contas).toEqual([contaX]);
    expect(await m.filas.temResponsavelAtivo(filaId, { jornada: "EMPRESA", contaId: contaX })).toBe(false); // sem membros
    // Sem auditoria da troca recusada.
    expect(m.acesso.auditoria.registros.filter((r) => r.acao === "atendimento.fila_alterada")).toHaveLength(0);
  });

  it("trocar_contas_sem_chave_afetada_e_permitido", async () => {
    const { m, ceo } = await mundoComCeo();
    const { filaId, contas } = await m.filaPronta(ceo);
    const [contaX] = contas as [Id];
    const contaY = m.novaConta();
    m.chaves.ativar(filaId, { jornada: "EMPRESA", contaId: contaX });
    // Chave ativa de outra fila não bloqueia esta.
    m.chaves.ativar(novoId(), { jornada: "EMPRESA", contaId: contaY });
    expect((await m.gerenciarFilas.desativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);

    // Acrescentar conta mantendo X: a chave de X continua atendida.
    const soma = await m.gerenciarFilas.alterar(ceo, { filaId, contas: [contaX, contaY], requestId: REQUEST_ID });
    expect(soma.ok && soma.valor.contas).toEqual([contaX, contaY]);

    // Sem chave ativa de X (desativada no catálogo), X pode sair.
    m.chaves.desativarTodas(filaId);
    const troca = await m.gerenciarFilas.alterar(ceo, { filaId, contas: [contaY], requestId: REQUEST_ID });
    expect(troca.ok && troca.valor.contas).toEqual([contaY]);
  });

  it("horario_da_fila_e_prazo_util", async () => {
    const { m, ceo } = await mundoComCeo();
    const { filaId } = await m.filaPronta(ceo);
    const sexta1750 = new Date("2026-12-04T20:50:00.000Z");
    const venc = await m.horario.somarPrazoUtil(filaId, sexta1750, PRAZO_30_MIN);
    expect(venc.ok && venc.valor.toISOString()).toBe("2026-12-07T11:20:00.000Z");
    const prox = await m.horario.proximoInstanteUtil(filaId, sexta1750);
    expect(prox.ok && prox.valor.toISOString()).toBe(sexta1750.toISOString());
    const semFila = await m.horario.somarPrazoUtil(novoId(), sexta1750, 30);
    expect(!semFila.ok && semFila.erro.codigo).toBe("NAO_ENCONTRADO");
    const f = await m.gerenciarFilas.criar(ceo, { nome: "Sem horário", jornada: "EMPRESA", contas: [m.novaConta()], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    const semHorario = await m.horario.proximoInstanteUtil(f.valor.id, sexta1750);
    expect(!semHorario.ok && semHorario.erro.codigo).toBe("CONFLITO");
  });

  describe("FilaReserva", () => {
    it("seed_cria_reserva_unica_do_ceo_e_e_idempotente", async () => {
      const { m, ceo } = await mundoComCeo();
      const r1 = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
      expect(r1.ok && r1.valor).toMatchObject({ jaAplicado: false, aguardandoCeo: false, criados: 1 });
      const reserva = await m.filas.reserva();
      expect(reserva).toMatchObject({ id: FILA_RESERVA_ID, reserva: true, jornada: null, contas: [] });
      // Sem EXEMPLO FICTÍCIO (produção): sem horário, sem prazo, inativa (D4).
      expect(reserva).toMatchObject({ horario: null, prazoPrimeiroContatoMin: null, estado: "INATIVA" });
      const membros = await m.gerenciarFilas.listarMembros(ceo, { filaId: FILA_RESERVA_ID });
      expect(membros.ok && membros.valor.map((x) => x.usuarioId)).toEqual([ceo.id]);

      const r2 = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
      expect(r2.ok && r2.valor).toMatchObject({ jaAplicado: true, criados: 0 });
      const lista = await m.gerenciarFilas.listar(ceo, { limite: 20, deslocamento: 0 });
      expect(lista.ok && lista.valor.itens.filter((f) => f.reserva)).toHaveLength(1);
    });

    it("seed_de_desenvolvimento_usa_exemplo_ficticio_e_ativa", async () => {
      const { m } = await mundoComCeo();
      await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
      expect(await m.filas.reserva()).toMatchObject({
        horario: SEG_A_SEX_8_18,
        prazoPrimeiroContatoMin: PRAZO_30_MIN,
        estado: "ATIVA",
      });
    });

    it("seed_sem_ceo_espera_e_nao_marca", async () => {
      const m = criarMundoAtendimento();
      const r = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
      expect(r.ok && r.valor).toMatchObject({ aguardandoCeo: true, criados: 0, jaAplicado: false });
      expect(await m.filas.reserva()).toBeNull();
      const ceo = await m.acesso.semear({ perfil: "CEO" });
      const depois = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
      expect(depois.ok && depois.valor).toMatchObject({ aguardandoCeo: false, criados: 1 });
      const membros = await m.gerenciarFilas.listarMembros(ceo, { filaId: FILA_RESERVA_ID });
      expect(membros.ok && membros.valor.map((x) => x.usuarioId)).toEqual([ceo.id]);
    });

    it("reserva_so_aceita_ceo_nao_perde_o_ultimo_e_nao_desativa", async () => {
      const { m, ceo } = await mundoComCeo();
      await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
      const atendente = await m.acesso.semear({ perfil: "ATENDENTE" });
      const r = await m.gerenciarFilas.adicionarMembro(ceo, { filaId: FILA_RESERVA_ID, usuarioId: atendente.id, requestId: REQUEST_ID });
      expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
      const ultimo = await m.gerenciarFilas.removerMembro(ceo, { filaId: FILA_RESERVA_ID, usuarioId: ceo.id, requestId: REQUEST_ID });
      expect(!ultimo.ok && ultimo.erro.codigo).toBe("CONFLITO");
      const desativar = await m.gerenciarFilas.desativar(ceo, { filaId: FILA_RESERVA_ID, requestId: REQUEST_ID });
      expect(!desativar.ok && desativar.erro.codigo).toBe("CONFLITO");
      const contas = await m.gerenciarFilas.alterar(ceo, { filaId: FILA_RESERVA_ID, contas: [m.novaConta()], requestId: REQUEST_ID });
      expect(!contas.ok && contas.erro.codigo).toBe("VALIDACAO");
      // A reserva não tem jornada: nenhuma chave aponta para ela.
      expect(await m.filas.temResponsavelAtivo(FILA_RESERVA_ID, { jornada: "EMPRESA", contaId: m.novaConta() })).toBe(false);
    });
  });
});
