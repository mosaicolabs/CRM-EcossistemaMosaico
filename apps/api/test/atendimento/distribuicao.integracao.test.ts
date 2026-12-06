import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { falha, novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import { RepositorioDistribuicaoPrisma } from "../../src/modules/atendimento/index.js";
import {
  LEAD_ATRIBUIDO,
  LEAD_NA_RESERVA,
  PRAZO_ESTOURADO,
  novoLead,
  type Jornada,
} from "../../src/modules/atendimento/index.js";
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
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria, infra.outbox_evento CASCADE`;
}

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const QUI_10H31 = new Date("2026-12-03T13:31:00.000Z");
/** Sábado 05/12/2026 22h em São Paulo → prazo segunda 8h30. */
const SAB_22H = new Date("2026-12-06T01:00:00.000Z");
const SEG_8H30 = new Date("2026-12-07T11:30:00.000Z");

describe("atendimento.distribuicao.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  const relogio = new RelogioFixo(QUI_10H);
  const uow = () => new UnidadeDeTrabalhoPrisma(prisma);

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
      criadoEm: QUI_10H,
      atualizadoEm: QUI_10H,
    };
    await uow().executar(async (tx) => {
      await new RepositorioUsuariosPrisma(prisma).salvar(tx, u);
      return ok(null);
    });
    return u;
  }

  /** CEO, funil padrão, reserva e uma fila ATIVA (EXEMPLO FICTÍCIO) com os atendentes pedidos. */
  async function preparar(quantos: number) {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Interna teste", requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const contaId = conta.valor.id;
    const { filas, atendentes } = atendimento.casosDeUso;
    const f = await filas.criar(ceo, { nome: "Fila teste", jornada: "EMPRESA", contas: [contaId], requestId: REQUEST_ID });
    if (!f.ok) throw new Error(f.erro.mensagem);
    const filaId = f.valor.id;
    for (const r of [
      await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
      await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID }),
      await filas.ativar(ceo, { filaId, requestId: REQUEST_ID }),
    ]) {
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    const membros: Usuario[] = [];
    for (let i = 0; i < quantos; i += 1) {
      const u = await semearUsuario("ATENDENTE");
      const h = await atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
      const d = await atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
      relogio.avancar(1000);
      const m = await filas.adicionarMembro(ceo, { filaId, usuarioId: u.id, requestId: REQUEST_ID });
      if (!h.ok || !d.ok || !m.ok) throw new Error("atendente não configurado");
      membros.push(u);
    }
    return { atendimento, ceo, contaId, filaId, membros };
  }

  async function novoLeadDaFila(atendimento: ReturnType<typeof criarComposicaoAtendimento>, filaId: Id, contaId: Id, jornada: Jornada = "EMPRESA") {
    const funil = await atendimento.funis.funilDe({ contaId });
    if (!funil.ok) throw new Error(funil.erro.mensagem);
    const l = novoLead({ jornada, contaId, ofertaId: novoId(), filaId }, funil.valor, relogio);
    if (!l.ok) throw new Error(l.erro.mensagem);
    return l.valor;
  }

  it("rodizio_concorrente_nao_repete_atendente", async () => {
    const { atendimento, contaId, filaId, membros } = await preparar(2);
    const [l1, l2] = await Promise.all([novoLeadDaFila(atendimento, filaId, contaId), novoLeadDaFila(atendimento, filaId, contaId)]);

    // Duas captações simultâneas na mesma fila, cada uma na sua transação.
    const [r1, r2] = await Promise.all([
      uow().executar((tx) => atendimento.distribuicao.atribuir(tx, l1!, QUI_10H, { requestId: REQUEST_ID })),
      uow().executar((tx) => atendimento.distribuicao.atribuir(tx, l2!, QUI_10H, { requestId: REQUEST_ID })),
    ]);
    if (!r1.ok || !r2.ok) throw new Error("distribuição falhou");
    expect([r1.valor.responsavelId, r2.valor.responsavelId].sort()).toEqual(membros.map((m) => m.id).sort());

    // Mais uma rodada concorrente maior: 6 leads, 2 atendentes → 3 para cada.
    const leads = await Promise.all(Array.from({ length: 6 }, () => novoLeadDaFila(atendimento, filaId, contaId)));
    const rs = await Promise.all(
      leads.map((l) => uow().executar((tx) => atendimento.distribuicao.atribuir(tx, l, QUI_10H, { requestId: REQUEST_ID }))),
    );
    const contagem = new Map<string, number>();
    for (const r of rs) {
      if (!r.ok) throw new Error("distribuição falhou");
      contagem.set(r.valor.responsavelId!, (contagem.get(r.valor.responsavelId!) ?? 0) + 1);
    }
    expect([...contagem.values()]).toEqual([3, 3]);
    expect(await prisma.outboxEvento.count({ where: { tipo: LEAD_ATRIBUIDO } })).toBe(8);
    expect(await prisma.tarefa.count({ where: { estado: "ABERTA" } })).toBe(8);
  });

  it("vencidas_sem_alerta_segue_o_cursor_vencimento_e_id", async () => {
    const { atendimento, contaId, filaId } = await preparar(1);
    for (let i = 0; i < 4; i += 1) {
      const lead = await novoLeadDaFila(atendimento, filaId, contaId);
      const r = await uow().executar((tx) => atendimento.distribuicao.atribuir(tx, lead, QUI_10H));
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    const repo = new RepositorioDistribuicaoPrisma(prisma);
    const todas = await repo.vencidasSemAlerta(QUI_10H31, 10);
    expect(todas).toHaveLength(4);
    const primeira = await repo.vencidasSemAlerta(QUI_10H31, 2);
    expect(primeira.map((t) => t.tarefaId)).toEqual(todas.slice(0, 2).map((t) => t.tarefaId));
    const ultima = primeira.at(-1)!;
    const segunda = await repo.vencidasSemAlerta(QUI_10H31, 2, { vencimento: ultima.vencimento, id: ultima.tarefaId });
    expect(segunda.map((t) => t.tarefaId)).toEqual(todas.slice(2).map((t) => t.tarefaId));
    const fim = segunda.at(-1)!;
    expect(await repo.vencidasSemAlerta(QUI_10H31, 2, { vencimento: fim.vencimento, id: fim.tarefaId })).toEqual([]);
  });

  it("prazo_estourado_emitido_uma_vez", async () => {
    const { atendimento, contaId, filaId } = await preparar(1);
    const lead = await novoLeadDaFila(atendimento, filaId, contaId);
    const r = await uow().executar((tx) => atendimento.distribuicao.atribuir(tx, lead, QUI_10H));
    if (!r.ok) throw new Error(r.erro.mensagem);

    // Dois verificadores ao mesmo tempo (ex.: dois workers), e depois mais uma passada.
    const [v1, v2] = await Promise.all([atendimento.prazos.verificar(QUI_10H31), atendimento.prazos.verificar(QUI_10H31)]);
    const alertados = (v1.ok ? v1.valor.alertados : 0) + (v2.ok ? v2.valor.alertados : 0);
    expect(alertados).toBe(1);
    const v3 = await atendimento.prazos.verificar(new Date("2026-12-03T14:00:00.000Z"));
    expect(v3.ok && v3.valor.alertados).toBe(0);

    expect(await prisma.outboxEvento.count({ where: { tipo: PRAZO_ESTOURADO } })).toBe(1);
    const evento = await prisma.outboxEvento.findFirstOrThrow({ where: { tipo: PRAZO_ESTOURADO } });
    expect(Object.keys(evento.dados as object).sort()).toEqual(
      ["contaId", "filaId", "gestorIds", "jornada", "leadId", "naReserva", "responsavelId", "tarefaId", "vencimento"].sort(),
    );
    const tarefa = await prisma.tarefa.findUniqueOrThrow({ where: { id: r.valor.tarefaId } });
    expect(tarefa.prazoEstouradoEm).toEqual(QUI_10H31);
    expect(await prisma.registroAuditoria.count({ where: { acao: "atendimento.prazo_estourado" } })).toBe(1);
  });

  it("atribuicao_grava_tudo_na_transacao_e_falha_nao_deixa_nada", async () => {
    const { atendimento, contaId, filaId, membros } = await preparar(1);

    // Quem chama falha depois de atribuir (ex.: erro na captação): nada fica.
    const desfeito = await novoLeadDaFila(atendimento, filaId, contaId);
    const r0 = await uow().executar(async (tx) => {
      const a = await atendimento.distribuicao.atribuir(tx, desfeito, QUI_10H);
      if (!a.ok) return a;
      return falha("VALIDACAO", "falha depois de atribuir");
    });
    expect(r0.ok).toBe(false);
    expect(await prisma.lead.count()).toBe(0);
    expect(await prisma.tarefa.count()).toBe(0);
    expect(await prisma.outboxEvento.count()).toBe(0);
    expect(await prisma.rodizioFila.count({ where: { ultimoUsuarioId: { not: null } } })).toBe(0);

    // Sábado 22h: ninguém disponível → reserva com o CEO; prazo na segunda 8h30.
    const lead = await novoLeadDaFila(atendimento, filaId, contaId);
    const r = await uow().executar((tx) => atendimento.distribuicao.atribuir(tx, lead, SAB_22H));
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.naReserva).toBe(true);
    expect(await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).toMatchObject({ filaId, naReserva: true });
    expect(await prisma.leadEmpresa.count({ where: { leadId: lead.id } })).toBe(1);
    const tarefa = await prisma.tarefa.findUniqueOrThrow({ where: { id: r.valor.tarefaId } });
    expect(tarefa).toMatchObject({ tipo: "PROXIMA_ACAO", estado: "ABERTA", vencimento: SEG_8H30 });
    expect(await prisma.outboxEvento.count({ where: { tipo: LEAD_NA_RESERVA } })).toBe(1);
    expect(membros).toHaveLength(1);

    // O banco recusa uma segunda tarefa ABERTA para o mesmo lead.
    await expect(
      prisma.tarefa.create({
        data: {
          id: novoId(),
          leadId: lead.id,
          tipo: "ACOMPANHAMENTO",
          descricao: "Outra",
          vencimento: SEG_8H30,
          estado: "ABERTA",
          criadoEm: QUI_10H,
          atualizadoEm: QUI_10H,
        },
      }),
    ).rejects.toThrow();
  });

  it("redistribuir_e_auto_redistribuicao_no_postgres", async () => {
    const { atendimento, ceo, contaId, filaId, membros } = await preparar(2);
    const [a, b] = membros as [Usuario, Usuario];
    const ligar = await atendimento.casosDeUso.filas.definirAutoRedistribuicao(ceo, { filaId, ligada: true, requestId: REQUEST_ID });
    expect(ligar.ok && ligar.valor.autoRedistribuir).toBe(true);

    const lead = await novoLeadDaFila(atendimento, filaId, contaId);
    const r = await uow().executar((tx) => atendimento.distribuicao.atribuir(tx, lead, QUI_10H));
    expect(r.ok && r.valor.responsavelId).toBe(a.id);

    const v = await atendimento.prazos.verificar(QUI_10H31);
    expect(v.ok && v.valor).toEqual({ alertados: 1, redistribuidos: 1, falharam: 0 });
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).responsavelId).toBe(b.id);
    expect(await prisma.tarefa.count({ where: { leadId: lead.id, estado: "CANCELADA" } })).toBe(1);
    expect(await prisma.tarefa.count({ where: { leadId: lead.id, estado: "ABERTA" } })).toBe(1);

    const manual = await atendimento.distribuicao.redistribuir(lead.id, a.id, ceo, { requestId: REQUEST_ID });
    expect(manual.ok).toBe(true);
    expect(await prisma.registroAuditoria.count({ where: { alvoId: lead.id, acao: "atendimento.lead_redistribuido" } })).toBe(2);
    expect(await prisma.outboxEvento.count({ where: { tipo: LEAD_ATRIBUIDO } })).toBe(3);
  });

  it("reserva_prazo_e_redistribuicao_com_pool_de_uma_conexao", { timeout: 30_000 }, async () => {
    // Regressão (correção 1): com UMA conexão no pool, qualquer leitura fora da transação dentro
    // de `atribuir`/`verificar`/`redistribuir` esperaria uma 2ª conexão; aqui ela falha em 2 s
    // (sem isso, esperaria o timeout da transação, com as travas seguras).
    const { ceo, contaId, filaId, membros } = await preparar(2);
    const uma = criarClientePrisma(urlDoBancoDeTeste(), { maxConexoes: 1, esperaConexaoMs: 2000 });
    try {
      const atendimento = criarComposicaoAtendimento(uma, { relogio });
      const uowUma = new UnidadeDeTrabalhoPrisma(uma);
      const ligar = await atendimento.casosDeUso.filas.definirAutoRedistribuicao(ceo, { filaId, ligada: true, requestId: REQUEST_ID });
      expect(ligar.ok).toBe(true);

      // Reserva (sábado 22h): dono CEO, gestores lidos na mesma transação.
      const naReserva = await novoLeadDaFila(atendimento, filaId, contaId);
      const r1 = await uowUma.executar((tx) => atendimento.distribuicao.atribuir(tx, naReserva, SAB_22H));
      expect(r1.ok && r1.valor).toMatchObject({ responsavelId: ceo.id, naReserva: true });
      // Reserva sem CEO na carteira: o CEO ativo mais antigo, lido na mesma transação.
      await prisma.filaMembro.deleteMany({ where: { usuarioId: ceo.id } });
      const semCeo = await novoLeadDaFila(atendimento, filaId, contaId);
      const r2 = await uowUma.executar((tx) => atendimento.distribuicao.atribuir(tx, semCeo, SAB_22H));
      expect(r2.ok && r2.valor.responsavelId).toBe(ceo.id);

      // Rodízio, prazo estourado com auto-redistribuição e redistribuição manual.
      const lead = await novoLeadDaFila(atendimento, filaId, contaId);
      const r3 = await uowUma.executar((tx) => atendimento.distribuicao.atribuir(tx, lead, QUI_10H));
      expect(r3.ok && r3.valor.responsavelId).toBe(membros[0]!.id);
      const v = await atendimento.prazos.verificar(QUI_10H31);
      expect(v.ok && v.valor).toEqual({ alertados: 1, redistribuidos: 1, falharam: 0 });
      const manual = await atendimento.distribuicao.redistribuir(lead.id, membros[0]!.id, ceo, { requestId: REQUEST_ID });
      expect(manual.ok).toBe(true);
      expect(await prisma.outboxEvento.count({ where: { tipo: PRAZO_ESTOURADO } })).toBe(1);
      expect(await prisma.outboxEvento.count({ where: { tipo: LEAD_NA_RESERVA } })).toBe(2);
    } finally {
      await uma.$disconnect();
    }
  });
});
