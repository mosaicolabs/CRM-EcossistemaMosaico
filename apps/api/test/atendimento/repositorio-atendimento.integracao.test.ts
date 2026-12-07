import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo, type Id, type Transacao, type UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import {
  FILA_RESERVA_ID,
  RepositorioAtendimentoPrisma,
  type Fila,
  type RepositorioAtendimento,
} from "../../src/modules/atendimento/index.js";
import { RepositorioAtendimentoEmMemoria } from "../../src/modules/atendimento/testes/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { PRAZO_30_MIN, REQUEST_ID, SEG_A_SEX_8_18 } from "./mundo.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria CASCADE`;
}

const AGORA = new Date("2026-12-03T12:00:00.000Z");
/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");

const fila = (p: Partial<Fila> = {}): Fila => ({
  id: novoId(),
  nome: `Fila ${novoId().slice(0, 8)}`,
  reserva: false,
  jornada: "EMPRESA",
  contas: [novoId()],
  horario: null,
  prazoPrimeiroContatoMin: null,
  estado: "INATIVA",
  autoRedistribuir: false,
  criadoEm: AGORA,
  atualizadoEm: AGORA,
  ...p,
});

interface Ambiente {
  repo: RepositorioAtendimento;
  uow: UnidadeDeTrabalho;
}

/** Bateria de contrato: roda igual contra o repositório em memória e o Prisma. */
function contratoRepositorioAtendimento(nome: string, preparar: () => Promise<Ambiente>): void {
  describe(nome, () => {
    let repo: RepositorioAtendimento;
    let uow: UnidadeDeTrabalho;
    const gravar = (fn: (tx: Transacao) => Promise<void>) =>
      uow.executar(async (tx) => {
        await fn(tx);
        return ok(null);
      });

    beforeEach(async () => {
      ({ repo, uow } = await preparar());
    });

    it("grava_e_le_fila_com_contas_horario_e_prazo", async () => {
      const contas = [novoId(), novoId()].sort() as Id[];
      const f = fila({ contas, horario: SEG_A_SEX_8_18, prazoPrimeiroContatoMin: 30, estado: "ATIVA" });
      await gravar((tx) => repo.salvarFila(tx, f));
      expect(await repo.buscarFila(f.id)).toEqual(f);
      // Troca de contas substitui o conjunto; horário volta a "não configurado".
      const outra = novoId();
      const alterada = { ...f, contas: [outra], horario: null, prazoPrimeiroContatoMin: null, estado: "INATIVA" as const };
      await gravar((tx) => repo.salvarFila(tx, alterada));
      expect(await repo.buscarFila(f.id)).toEqual(alterada);
      expect(await repo.buscarFila(novoId())).toBeNull();
    });

    it("nome_repetido_e_segunda_reserva_conflitam", async () => {
      const a = fila({ nome: "Mesmo nome" });
      await gravar((tx) => repo.salvarFila(tx, a));
      await expect(gravar((tx) => repo.salvarFila(tx, fila({ nome: "Mesmo nome" })))).rejects.toThrow(/unicidade/);
      const r1 = fila({ reserva: true, jornada: null, contas: [] });
      await gravar((tx) => repo.salvarFila(tx, r1));
      await expect(gravar((tx) => repo.salvarFila(tx, fila({ reserva: true, jornada: null, contas: [] })))).rejects.toThrow(
        /unicidade/,
      );
      expect((await repo.buscarFilaReserva())?.id).toBe(r1.id);
    });

    it("carteira_em_ordem_de_entrada_sem_repetidos_e_com_rollback", async () => {
      const f = fila();
      await gravar((tx) => repo.salvarFila(tx, f));
      const [u1, u2] = [novoId(), novoId()];
      await gravar((tx) => repo.adicionarMembro(tx, f.id, u2, new Date(AGORA.getTime() + 1000)));
      await gravar((tx) => repo.adicionarMembro(tx, f.id, u1, new Date(AGORA.getTime() + 2000)));
      expect((await repo.listarMembros(f.id)).map((m) => m.usuarioId)).toEqual([u2, u1]);
      await expect(gravar((tx) => repo.adicionarMembro(tx, f.id, u1, AGORA))).rejects.toThrow(/unicidade/);
      // Falha no meio da transação desfaz a remoção.
      await expect(
        gravar(async (tx) => {
          await repo.removerMembro(tx, f.id, u1);
          throw new Error("falha proposital");
        }),
      ).rejects.toThrow("falha proposital");
      expect((await repo.listarMembros(f.id)).map((m) => m.usuarioId)).toEqual([u2, u1]);
      let removeu = false;
      await gravar(async (tx) => {
        removeu = await repo.removerMembro(tx, f.id, u1);
      });
      expect(removeu).toBe(true);
      await gravar(async (tx) => {
        removeu = await repo.removerMembro(tx, f.id, u1);
      });
      expect(removeu).toBe(false);
    });

    it("atendente_grava_e_le", async () => {
      const usuarioId = novoId();
      expect(await repo.buscarAtendente(usuarioId)).toBeNull();
      const a = { usuarioId, disponivel: true, horarioTrabalho: SEG_A_SEX_8_18, atualizadoEm: AGORA };
      await gravar((tx) => repo.salvarAtendente(tx, a));
      expect(await repo.buscarAtendente(usuarioId)).toEqual(a);
      const sem = { ...a, disponivel: false, horarioTrabalho: null };
      await gravar((tx) => repo.salvarAtendente(tx, sem));
      expect(await repo.buscarAtendente(usuarioId)).toEqual(sem);
    });

    it("marca_do_seed_por_versao", async () => {
      let aplicado = true;
      await gravar(async (tx) => {
        aplicado = await repo.seedAplicado(1, tx);
      });
      expect(aplicado).toBe(false);
      await gravar((tx) => repo.registrarSeed(tx, 1, AGORA));
      await gravar(async (tx) => {
        aplicado = await repo.seedAplicado(1, tx);
      });
      expect(aplicado).toBe(true);
    });
  });
}

describe("atendimento.repositorio (contrato)", () => {
  contratoRepositorioAtendimento("em memória", async () => ({
    repo: new RepositorioAtendimentoEmMemoria(),
    uow: new UnidadeDeTrabalhoEmMemoria(new OutboxEmMemoria()),
  }));
  contratoRepositorioAtendimento("prisma", async () => {
    await limpar();
    return { repo: new RepositorioAtendimentoPrisma(prisma), uow: new UnidadeDeTrabalhoPrisma(prisma) };
  });
});

describe("atendimento.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  const usuarios = () => new RepositorioUsuariosPrisma(prisma);
  async function semearUsuario(perfil: Perfil, contas: Id[] = []): Promise<Usuario> {
    const id = novoId();
    const u: Usuario = {
      id,
      idExterno: `user_${id.slice(0, 8)}`,
      email: `${id.slice(0, 8)}@exemplo.test`,
      nome: "Nome de Teste",
      perfil,
      estado: "ATIVO",
      contasNaCarteira: contas,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    };
    await new UnidadeDeTrabalhoPrisma(prisma).executar(async (tx) => {
      await usuarios().salvar(tx, u);
      return ok(null);
    });
    return u;
  }

  it("chave_so_ativa_com_fila_operando_da_mesma_jornada_e_conta_e_responsavel", async () => {
    const relogio = new RelogioFixo(AGORA);
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const at = await semearUsuario("ATENDENTE");

    // Catálogo de teste (sem depender do seed nem de ids fixos).
    const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Interna teste", requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const oferta = await catalogo.casosDeUso.ofertas.criar(ceo, {
      contaId: conta.valor.id,
      nome: "Oferta teste",
      jornada: "EMPRESA",
      requestId: REQUEST_ID,
    });
    if (!oferta.ok) throw new Error(oferta.erro.mensagem);
    const chave = await catalogo.casosDeUso.chaves.criar(ceo, { ofertaId: oferta.valor.id, rotulo: "Chave", requestId: REQUEST_ID });
    if (!chave.ok) throw new Error(chave.erro.mensagem);

    const { filas, atendentes } = atendimento.casosDeUso;
    const f = await filas.criar(ceo, { nome: "Empresas", jornada: "EMPRESA", contas: [conta.valor.id], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    const filaId = f.valor.id;
    await catalogo.casosDeUso.chaves.alterar(ceo, { id: chave.valor.id, filaId, requestId: REQUEST_ID });
    const ativar = () => catalogo.casosDeUso.ativarChave.executar(ceo, { chaveId: chave.valor.id, requestId: REQUEST_ID });

    // Fila inativa (sem horário e prazo): não.
    expect((await ativar()).ok).toBe(false);
    await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID });
    expect((await filas.ativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    // Fila operando, mas carteira vazia: não.
    const semResp = await ativar();
    expect(!semResp.ok && semResp.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");
    // Atendente na carteira sem horário de trabalho: ainda não.
    await filas.adicionarMembro(ceo, { filaId, usuarioId: at.id, requestId: REQUEST_ID });
    expect((await ativar()).ok).toBe(false);
    await atendentes.definirHorarioTrabalho(ceo, { usuarioId: at.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    const ativa = await ativar();
    expect(ativa.ok && ativa.valor.estado).toBe("ATIVA");

    // Disponibilidade e prazo útil lidos do PostgreSQL.
    expect(await atendimento.filas.atendentesDisponiveis(filaId, QUI_10H)).toEqual([]);
    await atendentes.alterarDisponibilidade(at, { disponivel: true, requestId: REQUEST_ID });
    expect((await atendimento.filas.atendentesDisponiveis(filaId, QUI_10H)).map((u) => u.id)).toEqual([at.id]);
    const venc = await atendimento.horario.somarPrazoUtil(filaId, new Date("2026-12-04T20:50:00.000Z"), PRAZO_30_MIN);
    expect(venc.ok && venc.valor.toISOString()).toBe("2026-12-07T11:20:00.000Z");

    // Auditoria na mesma transação, sem dado pessoal.
    const acoes = (await prisma.registroAuditoria.findMany({ where: { alvoId: filaId } })).map((r) => r.acao);
    expect(acoes).toEqual(
      expect.arrayContaining([
        "atendimento.fila_criada",
        "atendimento.fila_horario_definido",
        "atendimento.fila_prazo_definido",
        "atendimento.fila_ativada",
        "atendimento.carteira_membro_adicionado",
      ]),
    );
    const tudo = JSON.stringify(await prisma.registroAuditoria.findMany());
    expect(tudo).not.toContain(at.email);
  });

  it("chave_de_outra_jornada_ou_conta_nao_ativa", async () => {
    const relogio = new RelogioFixo(AGORA);
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const at = await semearUsuario("ATENDENTE");
    const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Interna", requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const afiliado = await catalogo.casosDeUso.ofertas.criar(ceo, { contaId: conta.valor.id, nome: "Renda", jornada: "AFILIADO", requestId: REQUEST_ID });
    if (!afiliado.ok) throw new Error(afiliado.erro.mensagem);
    const chave = await catalogo.casosDeUso.chaves.criar(ceo, { ofertaId: afiliado.valor.id, rotulo: "K", requestId: REQUEST_ID });
    if (!chave.ok) throw new Error(chave.erro.mensagem);

    const { filas, atendentes } = atendimento.casosDeUso;
    await atendentes.definirHorarioTrabalho(ceo, { usuarioId: at.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    // Fila de EMPRESA da mesma conta: jornada diferente da chave (AFILIADO).
    const f = await filas.criar(ceo, { nome: "Empresas", jornada: "EMPRESA", contas: [conta.valor.id], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    await filas.definirHorario(ceo, { filaId: f.valor.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    await filas.definirPrazo(ceo, { filaId: f.valor.id, minutos: PRAZO_30_MIN, requestId: REQUEST_ID });
    await filas.ativar(ceo, { filaId: f.valor.id, requestId: REQUEST_ID });
    await filas.adicionarMembro(ceo, { filaId: f.valor.id, usuarioId: at.id, requestId: REQUEST_ID });
    await catalogo.casosDeUso.chaves.alterar(ceo, { id: chave.valor.id, filaId: f.valor.id, requestId: REQUEST_ID });
    const r = await catalogo.casosDeUso.ativarChave.executar(ceo, { chaveId: chave.valor.id, requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");
    expect(await atendimento.filas.temResponsavelAtivo(f.valor.id, { jornada: "EMPRESA", contaId: conta.valor.id })).toBe(true);
  });

  it("trocar_contas_de_fila_com_chave_ativa_da_conta_removida_conflita_no_postgres", async () => {
    const relogio = new RelogioFixo(AGORA);
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const at = await semearUsuario("ATENDENTE");
    const c = catalogo.casosDeUso;
    const contaX = await c.contas.criar(ceo, { tipo: "INTERNA", nome: "Conta X", requestId: REQUEST_ID });
    const contaY = await c.contas.criar(ceo, { tipo: "INTERNA", nome: "Conta Y", requestId: REQUEST_ID });
    if (!contaX.ok || !contaY.ok) throw new Error("contas");
    const oferta = await c.ofertas.criar(ceo, { contaId: contaX.valor.id, nome: "Oferta X", jornada: "EMPRESA", requestId: REQUEST_ID });
    if (!oferta.ok) throw new Error(oferta.erro.mensagem);
    const chave = await c.chaves.criar(ceo, { ofertaId: oferta.valor.id, rotulo: "Chave X", requestId: REQUEST_ID });
    if (!chave.ok) throw new Error(chave.erro.mensagem);

    const { filas, atendentes } = atendimento.casosDeUso;
    await atendentes.definirHorarioTrabalho(ceo, { usuarioId: at.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    const f = await filas.criar(ceo, { nome: "Fila X", jornada: "EMPRESA", contas: [contaX.valor.id], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    const filaId = f.valor.id;
    await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID });
    await filas.ativar(ceo, { filaId, requestId: REQUEST_ID });
    await filas.adicionarMembro(ceo, { filaId, usuarioId: at.id, requestId: REQUEST_ID });
    await c.chaves.alterar(ceo, { id: chave.valor.id, filaId, requestId: REQUEST_ID });
    const ativa = await c.ativarChave.executar(ceo, { chaveId: chave.valor.id, requestId: REQUEST_ID });
    expect(ativa.ok).toBe(true);

    // desativar → trocar X por Y → reativar: a troca é recusada e a fila continua atendendo X.
    expect((await filas.desativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    const troca = await filas.alterar(ceo, { filaId, contas: [contaY.valor.id], requestId: REQUEST_ID });
    expect(!troca.ok && troca.erro.codigo).toBe("CONFLITO");
    expect(!troca.ok && troca.erro.detalhes).toEqual({ campo: "contas", motivo: "FILA_PERDERIA_CHAVE_ATIVA" });
    expect((await filas.ativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    expect((await prisma.filaConta.findMany({ where: { filaId } })).map((l) => l.contaId)).toEqual([contaX.valor.id]);

    // Acrescentar Y mantendo X é permitido; depois de desativar a chave, X pode sair.
    expect((await filas.desativar(ceo, { filaId, requestId: REQUEST_ID })).ok).toBe(true);
    expect((await filas.alterar(ceo, { filaId, contas: [contaX.valor.id, contaY.valor.id], requestId: REQUEST_ID })).ok).toBe(true);
    expect((await c.chaves.desativar(ceo, { id: chave.valor.id, requestId: REQUEST_ID })).ok).toBe(true);
    const sai = await filas.alterar(ceo, { filaId, contas: [contaY.valor.id], requestId: REQUEST_ID });
    expect(sai.ok && sai.valor.contas).toEqual([contaY.valor.id]);
  });

  it("fila_com_conta_inexistente_no_catalogo_e_recusada", async () => {
    const atendimento = criarComposicaoAtendimento(prisma);
    const ceo = await semearUsuario("CEO");
    const r = await atendimento.casosDeUso.filas.criar(ceo, { nome: "X", jornada: "EMPRESA", contas: [novoId()], requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(await prisma.fila.count()).toBe(0);
  });

  it("seed_cria_reserva_unica_do_ceo_uma_vez", async () => {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio: new RelogioFixo(AGORA) });
    const semCeo = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    expect(semCeo.ok && semCeo.valor.aguardandoCeo).toBe(true);
    expect(await prisma.seedAtendimento.count()).toBe(0);

    const ceo = await semearUsuario("CEO");
    const [a, b] = await Promise.all([
      atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true }),
      atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true }),
    ]);
    expect([a, b].map((r) => r.ok && r.valor.criados).sort()).toEqual([0, 1]);
    const reservas = await prisma.fila.findMany({ where: { reserva: true }, include: { membros: true } });
    expect(reservas).toHaveLength(1);
    expect(reservas[0]).toMatchObject({ id: FILA_RESERVA_ID, jornada: null, estado: "ATIVA", prazoPrimeiroContatoMin: 30 });
    expect(reservas[0]?.membros.map((m) => m.usuarioId)).toEqual([ceo.id]);
    expect(await prisma.registroAuditoria.count({ where: { atorId: "sistema", alvoId: FILA_RESERVA_ID } })).toBe(1);
  });

  it("banco_recusa_fila_ativa_sem_configuracao_segunda_reserva_e_prazo_invalido", async () => {
    const base = { nome: "F", estado: "INATIVA" as const, criadoEm: AGORA, atualizadoEm: AGORA };
    await expect(prisma.fila.create({ data: { ...base, id: novoId(), nome: "A", jornada: "EMPRESA", estado: "ATIVA" } })).rejects.toThrow();
    await expect(prisma.fila.create({ data: { ...base, id: novoId(), nome: "B", jornada: "EMPRESA", prazoPrimeiroContatoMin: 0 } })).rejects.toThrow();
    await expect(prisma.fila.create({ data: { ...base, id: novoId(), nome: "C", reserva: true, jornada: "EMPRESA" } })).rejects.toThrow();
    await expect(prisma.fila.create({ data: { ...base, id: novoId(), nome: "D" } })).rejects.toThrow();
    await prisma.fila.create({ data: { ...base, id: novoId(), nome: "R1", reserva: true } });
    await expect(prisma.fila.create({ data: { ...base, id: novoId(), nome: "R2", reserva: true } })).rejects.toThrow();
    await expect(
      prisma.fila.create({ data: { ...base, id: novoId(), nome: "E", jornada: "EMPRESA", horario: [] } }),
    ).rejects.toThrow();
  });
});
