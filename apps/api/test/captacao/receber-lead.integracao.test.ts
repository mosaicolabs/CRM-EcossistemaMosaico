import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { TOKEN_ANTIROBO_DE_TESTE, VERSAO_ACEITE_PENDENTE } from "@mosaico-crm/contracts";
import { novoId, ok, RelogioFixo } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento, criarComposicaoCaptacao, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import { LEAD_ATRIBUIDO } from "../../src/modules/atendimento/index.js";
import {
  AtendimentoPorModulo,
  ChavesPorCatalogo,
  ContadorDeLimitePrisma,
  LEAD_RECEBIDO,
  ReceberLead,
  RepositorioCaptacaoPrisma,
  VerificadorAntiRoboDeTeste,
  type ComandoReceberLead,
} from "../../src/modules/captacao/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { PRAZO_30_MIN, REQUEST_ID, SEG_A_SEX_8_18 } from "../atendimento/mundo.js";
import { dadosAfiliadoExemplo, dadosEmpresaExemplo } from "./mundo.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE captacao.limite_envio, captacao.atribuicao, captacao.idempotencia, captacao.recibo, atendimento.possivel_mesmo_contato, atendimento.historico_lead, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria, infra.outbox_evento CASCADE`;
}

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const CTX = { requestId: "req-captacao-int", ip: "203.0.113.20" };

describe("captacao.receber-lead.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  const relogio = new RelogioFixo(QUI_10H);

  async function semearUsuario(perfil: Perfil): Promise<Usuario> {
    const id = novoId();
    const u: Usuario = {
      id,
      idExterno: `user_${id.slice(0, 8)}`,
      email: `${id.slice(0, 8)}@exemplo.test`,
      nome: "Nome de Teste",
      perfil,
      estado: "ATIVO",
      contasNaCarteira: [],
      criadoEm: QUI_10H,
      atualizadoEm: QUI_10H,
    };
    await new UnidadeDeTrabalhoPrisma(prisma).executar(async (tx) => {
      await new RepositorioUsuariosPrisma(prisma).salvar(tx, u);
      return ok(null);
    });
    return u;
  }

  /**
   * CEO, funil padrão, reserva; conta INTERNA com ofertas AFILIADO e EMPRESA; uma fila ATIVA por
   * jornada (EXEMPLO FICTÍCIO: 8h–18h seg–sex, 30 min) com um atendente; uma chave ATIVA por fila.
   */
  async function preparar() {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio, verificadorDeFila: atendimento.verificadorDeFila });
    const ceo = await semearUsuario("CEO");
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Interna teste", requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const contaId = conta.valor.id;
    const { filas, atendentes } = atendimento.casosDeUso;
    const atendente = await semearUsuario("ATENDENTE");
    const h = await atendentes.definirHorarioTrabalho(ceo, { usuarioId: atendente.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
    const d = await atendentes.alterarDisponibilidade(atendente, { disponivel: true, requestId: REQUEST_ID });
    if (!h.ok || !d.ok) throw new Error("atendente não configurado");

    const chaves: Record<"AFILIADO" | "EMPRESA", string> = { AFILIADO: "", EMPRESA: "" };
    for (const jornada of ["AFILIADO", "EMPRESA"] as const) {
      const f = await filas.criar(ceo, { nome: `Fila ${jornada}`, jornada, contas: [contaId], requestId: REQUEST_ID });
      if (!f.ok) throw new Error(f.erro.mensagem);
      const filaId = f.valor.id;
      for (const r of [
        await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
        await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID }),
        await filas.ativar(ceo, { filaId, requestId: REQUEST_ID }),
        await filas.adicionarMembro(ceo, { filaId, usuarioId: atendente.id, requestId: REQUEST_ID }),
      ]) {
        if (!r.ok) throw new Error(r.erro.mensagem);
      }
      const oferta = await catalogo.casosDeUso.ofertas.criar(ceo, { contaId, nome: `Oferta ${jornada}`, jornada, requestId: REQUEST_ID });
      if (!oferta.ok) throw new Error(oferta.erro.mensagem);
      const chave = await catalogo.casosDeUso.chaves.criar(ceo, { ofertaId: oferta.valor.id, rotulo: "Teste", filaId, requestId: REQUEST_ID });
      if (!chave.ok) throw new Error(chave.erro.mensagem);
      const ativa = await catalogo.casosDeUso.ativarChave.executar(ceo, { chaveId: chave.valor.id, requestId: REQUEST_ID });
      if (!ativa.ok) throw new Error(ativa.erro.mensagem);
      chaves[jornada] = chave.valor.valor;
    }
    return { atendimento, catalogo, ceo, atendente, contaId, chaves };
  }

  function comando(chaveFormulario: string, dados: Record<string, unknown>, parcial: Partial<ComandoReceberLead> = {}): ComandoReceberLead {
    return {
      chaveFormulario,
      idempotencia: novoId(),
      dados,
      aceite: { versao: VERSAO_ACEITE_PENDENTE },
      antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE },
      ...parcial,
    };
  }

  it("transacao_grava_lead_atribuicao_tarefa_historico_e_outbox", async () => {
    const { chaves, atendente, contaId } = await preparar();
    const { receberLead } = criarComposicaoCaptacao(prisma, { ambiente: "test", relogio });
    const landingId = novoId();
    const r = await receberLead.executar(
      comando(chaves.AFILIADO, dadosAfiliadoExemplo({ interesse: { produto: "free", origem: "seu-produto", em: "2026-12-03T12:59:00.000Z" } }), {
        atribuicao: { origem: "site-renda-mosaico", utm: { source: "instagram", campaign: "exemplo" }, gclid: "g.exemplo", landingId },
      }),
      CTX,
    );
    if (!r.ok) throw new Error(r.erro.mensagem);

    const lead = await prisma.lead.findFirstOrThrow({ include: { afiliado: true, contato: true, historico: true, tarefas: true } });
    expect(lead).toMatchObject({ jornada: "AFILIADO", contaId, responsavelId: atendente.id, naReserva: false });
    expect(lead.contato).toMatchObject({ telefone: "5524999990001", email: "pessoa.exemplo@exemplo.test", jornada: "AFILIADO" });
    expect(lead.afiliado).toMatchObject({ frente: "sem-preferencia", interesseProduto: "free", interesseOrigem: "seu-produto", comoConheceu: "instagram" });
    expect(lead.historico.map((h) => h.tipo)).toEqual(["RECEBIDO"]);
    expect(lead.tarefas).toHaveLength(1);
    const recibo = await prisma.recibo.findFirstOrThrow({ include: { atribuicao: true, idempotencia: true } });
    expect(recibo).toMatchObject({ protocolo: r.valor.protocolo, leadId: lead.id, novoLead: true, aceiteVersao: "PENDENTE" });
    expect(recibo.atribuicao).toMatchObject({ origem: "site-renda-mosaico", utmSource: "instagram", utmCampaign: "exemplo", gclid: "g.exemplo", landingId, fbclid: null });
    expect(recibo.idempotencia?.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(lead.historico[0]!.referenciaId).toBe(recibo.id);
    const tipos = (await prisma.outboxEvento.findMany({ select: { tipo: true, dados: true } }));
    expect(tipos.map((t) => t.tipo).sort()).toEqual([LEAD_ATRIBUIDO, LEAD_RECEBIDO].sort());
    // Eventos só com ids: nada do formulário.
    expect(JSON.stringify(tipos)).not.toMatch(/exemplo\.test|Pessoa Exemplo|99999/);
  });

  it("falha_no_meio_nao_deixa_nada", async () => {
    const { atendimento, catalogo, chaves } = await preparar();
    const repo = new RepositorioCaptacaoPrisma();
    const quebrado = Object.assign(Object.create(repo) as RepositorioCaptacaoPrisma, {
      salvarIdempotencia: async () => {
        throw new Error("falha simulada");
      },
    });
    const receberLead = new ReceberLead({
      uow: new UnidadeDeTrabalhoPrisma(prisma),
      repo: quebrado,
      chaves: new ChavesPorCatalogo(catalogo.resolverChave),
      atendimento: new AtendimentoPorModulo(atendimento.entradaDeLeads),
      antiRobo: new VerificadorAntiRoboDeTeste("test"),
      outbox: new OutboxPrisma(),
      relogio,
      politica: { aceitaVersaoPendente: true },
    });
    const eventosAntes = await prisma.outboxEvento.count();
    await expect(receberLead.executar(comando(chaves.EMPRESA, dadosEmpresaExemplo()), CTX)).rejects.toThrow();
    expect(await prisma.lead.count()).toBe(0);
    expect(await prisma.leadEmpresa.count()).toBe(0);
    expect(await prisma.contatoLead.count()).toBe(0);
    expect(await prisma.historicoLead.count()).toBe(0);
    expect(await prisma.tarefa.count()).toBe(0);
    expect(await prisma.recibo.count()).toBe(0);
    expect(await prisma.atribuicao.count()).toBe(0);
    expect(await prisma.outboxEvento.count()).toBe(eventosAntes);
  });

  it("concorrencia_mesmo_contato_e_mesma_idempotencia", async () => {
    const { chaves } = await preparar();
    const { receberLead } = criarComposicaoCaptacao(prisma, { ambiente: "test", relogio });
    // Mesmo contato, idempotências diferentes, ao mesmo tempo: um lead, dois recibos.
    const rs = await Promise.all(
      [0, 1, 2].map(() => receberLead.executar(comando(chaves.EMPRESA, dadosEmpresaExemplo({ contato: "(24) 97777-0000" })), CTX)),
    );
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(await prisma.lead.count()).toBe(1);
    expect(await prisma.recibo.count()).toBe(3);
    expect((await prisma.historicoLead.findMany()).map((h) => h.tipo).sort()).toEqual(["RECEBIDO", "REENVIO", "REENVIO"]);

    // Mesma idempotência e mesmo conteúdo ao mesmo tempo: um recibo e o mesmo protocolo.
    const cmd = comando(chaves.EMPRESA, dadosEmpresaExemplo({ contato: "outra.pessoa@exemplo.test" }));
    const [a, b] = await Promise.all([receberLead.executar(cmd, CTX), receberLead.executar(cmd, CTX)]);
    if (!a.ok || !b.ok) throw new Error("falhou");
    expect(a.valor.protocolo).toBe(b.valor.protocolo);
    expect(await prisma.recibo.count()).toBe(4);
  });

  it("mesmo_telefone_outra_jornada_cria_outro_registro_com_aviso", async () => {
    const { chaves } = await preparar();
    const { receberLead } = criarComposicaoCaptacao(prisma, { ambiente: "test", relogio });
    await receberLead.executar(comando(chaves.AFILIADO, dadosAfiliadoExemplo({ whatsapp: "(24) 96666-5555" })), CTX);
    await receberLead.executar(comando(chaves.EMPRESA, dadosEmpresaExemplo({ contato: "24966665555" })), CTX);
    const leads = await prisma.lead.findMany({ include: { mesmoContato: true } });
    expect(leads.map((l) => l.jornada).sort()).toEqual(["AFILIADO", "EMPRESA"]);
    for (const l of leads) expect(l.mesmoContato).toHaveLength(1);
  });

  it("aceite_pendente_recusado_em_producao", async () => {
    const { chaves } = await preparar();
    // Sem anti-robô real, a composição de produção recusa subir (D8).
    expect(() => criarComposicaoCaptacao(prisma, { ambiente: "production" })).toThrow(/recusado/);
    // Com um verificador injetado (o Turnstile, no futuro), o aceite PENDENTE é recusado (D13).
    const { receberLead } = criarComposicaoCaptacao(prisma, {
      ambiente: "production",
      relogio,
      antiRobo: { verificar: async () => true },
    });
    const r = await receberLead.executar(comando(chaves.EMPRESA, dadosEmpresaExemplo()), CTX);
    expect(r).toEqual({ ok: false, erro: expect.objectContaining({ codigo: "VALIDACAO", detalhes: { campo: "aceite.versao" } }) });
    expect(await prisma.recibo.count()).toBe(0);
  });

  it("contador_de_limite_no_postgres_reinicia_a_janela", async () => {
    const contador = new ContadorDeLimitePrisma(prisma);
    const chave = "a".repeat(64);
    const t0 = new Date("2026-12-03T13:00:00.000Z");
    expect((await contador.incrementar(chave, 60_000, t0)).total).toBe(1);
    const dois = await contador.incrementar(chave, 60_000, new Date(t0.getTime() + 1000));
    expect(dois).toEqual({ total: 2, reiniciaEm: new Date(t0.getTime() + 60_000) });
    const depois = await contador.incrementar(chave, 60_000, new Date(t0.getTime() + 61_000));
    expect(depois.total).toBe(1);
    const simultaneos = await Promise.all(Array.from({ length: 5 }, () => contador.incrementar("b".repeat(64), 60_000, t0)));
    expect(simultaneos.map((s) => s.total).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("limpar_vencidos_apaga_so_os_baldes_vencidos_antes_do_corte", async () => {
    const contador = new ContadorDeLimitePrisma(prisma);
    const t0 = new Date("2026-12-03T13:00:00.000Z");
    await contador.incrementar("c".repeat(64), 60_000, t0); // vence 13:01
    await contador.incrementar("d".repeat(64), 60_000, new Date(t0.getTime() + 600_000)); // vence 13:11
    const apagados = await contador.limparVencidos(new Date(t0.getTime() + 5 * 60_000)); // corte 13:05
    expect(apagados).toBe(1);
    const restantes = await prisma.$queryRaw<Array<{ chave: string }>>`SELECT chave FROM captacao.limite_envio`;
    expect(restantes.map((r) => r.chave)).toEqual(["d".repeat(64)]);
  });
});
