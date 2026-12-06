import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import { FUNIL_PADRAO_ID, PRAZO_ESTOURADO, type Jornada } from "../../src/modules/atendimento/index.js";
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
  await prisma.$executeRaw`TRUNCATE TABLE captacao.atribuicao, captacao.idempotencia, captacao.recibo, atendimento.nota_lead, atendimento.movimento_lead, atendimento.historico_lead, atendimento.possivel_mesmo_contato, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria, infra.outbox_evento CASCADE`;
}

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const UMA_HORA = 3_600_000;
const CTX = { requestId: REQUEST_ID };

describe("atendimento.trabalho.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  let relogio = new RelogioFixo(QUI_10H);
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

  /** CEO, funil padrão, reserva e duas filas (EMPRESA e AFILIADO, EXEMPLO FICTÍCIO), um atendente em cada. */
  async function preparar() {
    relogio = new RelogioFixo(QUI_10H);
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const { filas, atendentes } = atendimento.casosDeUso;

    async function fila(jornada: Jornada) {
      const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: `Conta ${jornada}`, requestId: REQUEST_ID });
      if (!conta.ok) throw new Error(conta.erro.mensagem);
      const f = await filas.criar(ceo, { nome: `Fila ${jornada}`, jornada, contas: [conta.valor.id], requestId: REQUEST_ID });
      if (!f.ok) throw new Error(f.erro.mensagem);
      const filaId = f.valor.id;
      const u = await semearUsuario("ATENDENTE");
      for (const r of [
        await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
        await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID }),
        await filas.ativar(ceo, { filaId, requestId: REQUEST_ID }),
        await atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
        await atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID }),
        await filas.adicionarMembro(ceo, { filaId, usuarioId: u.id, requestId: REQUEST_ID }),
      ]) {
        if (!r.ok) throw new Error(r.erro.mensagem);
      }
      return { filaId, contaId: conta.valor.id as Id, atendente: u };
    }

    /** EXEMPLO FICTÍCIO: lead pela entrada do atendimento (como a captação faz). */
    async function chega(f: { filaId: Id; contaId: Id }, jornada: Jornada, opcoes: { telefone?: string; morno?: boolean } = {}) {
      const detalhes =
        jornada === "AFILIADO"
          ? {
              jornada,
              nome: "Pessoa Exemplo",
              cidade: "Cidade Exemplo",
              uf: "RJ",
              vendas: "sim",
              segmentos: ["servicos"],
              frente: "contabilidade",
              pagamento: "pix",
              comoConheceu: "instagram",
              indicacao: null,
              interesse: opcoes.morno ? { produto: "contabilidade", origem: "seu-produto", em: QUI_10H } : null,
            }
          : { jornada: "EMPRESA" as const, nome: "Pessoa Exemplo", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" };
      const reciboId = novoId();
      const r = await uow().executar((tx) =>
        atendimento.entradaDeLeads.registrar(
          tx,
          {
            contaId: f.contaId,
            ofertaId: novoId(),
            campanhaId: null,
            nichoId: null,
            filaId: f.filaId,
            contato: { telefone: opcoes.telefone ?? `219${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, email: null },
            detalhes: detalhes as never,
            referenciaId: reciboId,
          },
          relogio.agora(),
          CTX,
        ),
      );
      if (!r.ok) throw new Error(r.erro.mensagem);
      const tarefa = await prisma.tarefa.findFirst({ where: { leadId: r.valor.leadId, estado: "ABERTA" } });
      return { leadId: r.valor.leadId, reciboId, tarefaId: tarefa!.id as Id };
    }

    return { atendimento, ceo, fila, chega };
  }

  it("fila_de_leads_filtra_no_sql_pela_visibilidade_e_pelos_filtros", async () => {
    const { atendimento, ceo, fila, chega } = await preparar();
    const empresa = await fila("EMPRESA");
    const afiliado = await fila("AFILIADO");
    const a1 = await chega(empresa, "EMPRESA");
    relogio.avancar(1000);
    const b1 = await chega(afiliado, "AFILIADO", { morno: true });
    relogio.avancar(1000);
    const b2 = await chega(afiliado, "AFILIADO");
    const { leads } = atendimento.casosDeUso;
    const ids = async (ator: Usuario, filtro = {}, instante = relogio.agora()) => {
      const r = await leads.listar(ator, filtro, { limite: 50, deslocamento: 0 }, instante);
      if (!r.ok) return r.erro.codigo;
      return r.valor.itens.map((l) => l.id);
    };

    expect(await ids(ceo)).toEqual([b2.leadId, b1.leadId, a1.leadId]);
    expect(await ids(empresa.atendente)).toEqual([a1.leadId]);
    expect(await ids(afiliado.atendente)).toEqual([b2.leadId, b1.leadId]);
    expect(await ids(await semearUsuario("GESTOR_PARCEIRO", [empresa.contaId]))).toEqual([a1.leadId]);
    expect(await ids(await semearUsuario("GESTOR_AFILIADOS"))).toEqual([b2.leadId, b1.leadId]);
    expect(await ids(await semearUsuario("GESTOR_PARCEIRO"))).toBe("SEM_PERMISSAO");

    expect(await ids(ceo, { morno: true })).toEqual([b1.leadId]);
    expect(await ids(ceo, { morno: false, jornada: "AFILIADO" })).toEqual([b2.leadId]);
    expect(await ids(ceo, { contaId: empresa.contaId })).toEqual([a1.leadId]);
    expect(await ids(ceo, { responsavelId: afiliado.atendente.id })).toEqual([b2.leadId, b1.leadId]);
    expect(await ids(ceo, { prazoEstourado: true })).toEqual([]);
    expect(await ids(ceo, { prazoEstourado: true }, new Date(QUI_10H.getTime() + UMA_HORA))).toHaveLength(3);
    expect(await ids(empresa.atendente, { jornada: "AFILIADO" })).toEqual([]);

    const pagina = await leads.listar(ceo, {}, { limite: 2, deslocamento: 2 }, relogio.agora());
    expect(pagina.ok && pagina.valor).toMatchObject({ total: 3, itens: [{ id: a1.leadId, nome: "Pessoa Exemplo", estado: "ABERTO" }] });
    const resumoB1 = await leads.listar(ceo, { morno: true }, { limite: 1, deslocamento: 0 }, relogio.agora());
    expect(resumoB1.ok && resumoB1.valor.itens[0]).toMatchObject({ morno: true, jornada: "AFILIADO", tarefa: { prazoEstourado: false } });
  });

  it("concluir_mover_notas_ficha_e_linha_no_postgres", async () => {
    const { atendimento, ceo, fila, chega } = await preparar();
    const empresa = await fila("EMPRESA");
    const afiliado = await fila("AFILIADO");
    const a1 = await chega(empresa, "EMPRESA", { telefone: "21999990001" });
    const b1 = await chega(afiliado, "AFILIADO", { telefone: "21999990001" }); // possível mesmo contato
    const { tarefas, etapas, notas, leads, linha } = atendimento.casosDeUso;
    const at = empresa.atendente;
    // Atribuição de mídia gravada pela captação (aqui direto nas tabelas dela, para a ficha ler).
    await prisma.recibo.create({
      data: {
        id: a1.reciboId,
        protocolo: "TEST-0000-0001",
        leadId: a1.leadId,
        novoLead: true,
        chaveId: novoId(),
        jornada: "EMPRESA",
        contaId: empresa.contaId,
        ofertaId: novoId(),
        aceiteVersao: "PENDENTE",
        dados: {},
        requestId: REQUEST_ID,
        recebidoEm: QUI_10H,
        atribuicao: { create: { leadId: a1.leadId, origem: "site-teste", utmSource: "exemplo", landingId: null } },
      },
    });

    relogio.avancar(60_000);
    expect((await notas.adicionar(a1.leadId, "Prefere contato à tarde", at, CTX)).ok).toBe(true);
    relogio.avancar(60_000);
    const semProxima = await tarefas.concluir(a1.tarefaId, {}, at, CTX);
    expect(!semProxima.ok && semProxima.erro.codigo).toBe("VALIDACAO");
    const concluida = await tarefas.concluir(
      a1.tarefaId,
      { proxima: { descricao: "Enviar proposta", vencimento: new Date(relogio.agora().getTime() + UMA_HORA) } },
      at,
      CTX,
    );
    expect(concluida.ok).toBe(true);
    expect(await prisma.tarefa.count({ where: { leadId: a1.leadId, estado: "ABERTA" } })).toBe(1);

    const ficha = await leads.ficha(a1.leadId, at, CTX, relogio.agora());
    expect(ficha.ok).toBe(true);
    if (!ficha.ok) return;
    expect(ficha.valor.dados.contato).toEqual({ telefone: "5521999990001", email: null });
    expect(ficha.valor.dados.detalhes).toMatchObject({ jornada: "EMPRESA", empresa: "Empresa Exemplo" });
    expect(ficha.valor.atribuicoes).toEqual([
      expect.objectContaining({ reciboId: a1.reciboId, origem: "site-teste", utm: expect.objectContaining({ source: "exemplo" }) }),
    ]);
    expect(ficha.valor.tarefaAberta).toMatchObject({ descricao: "Enviar proposta" });
    // O atendente da fila de EMPRESA não enxerga o registro AFILIADO: só o aviso, sem o id.
    expect(ficha.valor.possivelMesmoContato).toEqual({ visiveis: [], haOutrosRelacionados: true });
    const doCeo = await leads.ficha(a1.leadId, ceo, CTX, relogio.agora());
    expect(doCeo.ok && doCeo.valor.possivelMesmoContato).toEqual({ visiveis: [b1.leadId], haOutrosRelacionados: false });

    relogio.avancar(60_000);
    const ganho = await prisma.etapa.findFirst({ where: { funilId: FUNIL_PADRAO_ID, categoriaBase: "GANHO" } });
    expect((await etapas.mover(a1.leadId, ganho!.id as Id, at, undefined, CTX)).ok).toBe(true);
    expect(await prisma.tarefa.count({ where: { leadId: a1.leadId, estado: "ABERTA" } })).toBe(0);
    expect(await prisma.tarefa.count({ where: { leadId: a1.leadId, estado: "CANCELADA" } })).toBe(1);

    const l = await linha.do(a1.leadId, ceo);
    expect(l.ok && l.valor.map((i) => i.tipo)).toEqual([
      "RECEBIDO",
      "ATRIBUICAO",
      "TAREFA_CRIADA",
      "NOTA",
      "TAREFA_CONCLUIDA",
      "TAREFA_CRIADA",
      "TAREFA_CANCELADA",
      "ETAPA",
    ]);
    // Nem a nota, nem o telefone, nem o nome vão para a auditoria ou para o outbox.
    const auditoria = JSON.stringify(await prisma.registroAuditoria.findMany());
    const outbox = JSON.stringify(await prisma.outboxEvento.findMany());
    for (const proibido of ["à tarde", "21999990001", "Pessoa Exemplo", "Enviar proposta"]) {
      expect(auditoria).not.toContain(proibido);
      expect(outbox).not.toContain(proibido);
    }
  });

  it("concluir_concorrente_e_prazo_nao_alerta_lead_encerrado_no_postgres", async () => {
    const { atendimento, fila, chega } = await preparar();
    const empresa = await fila("EMPRESA");
    const a1 = await chega(empresa, "EMPRESA");
    const { tarefas } = atendimento.casosDeUso;
    const proxima = { descricao: "Ligar", vencimento: new Date(QUI_10H.getTime() + UMA_HORA) };

    // Duas conclusões simultâneas + o verificador de prazos: travas lead → tarefa, sem deadlock.
    const [r1, r2, p] = await Promise.all([
      tarefas.concluir(a1.tarefaId, { proxima }, empresa.atendente, CTX),
      tarefas.concluir(a1.tarefaId, { proxima }, empresa.atendente, CTX),
      atendimento.prazos.verificar(new Date(QUI_10H.getTime() + 2 * UMA_HORA)),
    ]);
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    const perdedor = !r1.ok ? r1 : r2;
    expect(!perdedor.ok && perdedor.erro.codigo).toBe("CONFLITO");
    expect(p.ok).toBe(true);
    expect(await prisma.tarefa.count({ where: { leadId: a1.leadId, estado: "ABERTA" } })).toBe(1);

    // Dado antigo: lead PERDIDO com tarefa aberta vencida. O verificador não alerta e a cancela.
    const b = await chega(empresa, "EMPRESA");
    const perdido = await prisma.etapa.findFirst({ where: { funilId: FUNIL_PADRAO_ID, categoriaBase: "PERDIDO" } });
    await prisma.lead.update({ where: { id: b.leadId }, data: { etapaId: perdido!.id, motivoPerda: "x" } });
    await prisma.outboxEvento.deleteMany({ where: { tipo: PRAZO_ESTOURADO } });
    const v = await atendimento.prazos.verificar(new Date(QUI_10H.getTime() + 24 * UMA_HORA));
    expect(v.ok).toBe(true);
    const alertas = await prisma.outboxEvento.findMany({ where: { tipo: PRAZO_ESTOURADO } });
    expect(alertas.map((e) => (e.dados as { leadId: string }).leadId)).not.toContain(b.leadId);
    expect((await prisma.tarefa.findUnique({ where: { id: b.tarefaId } }))?.estado).toBe("CANCELADA");
  });

  it("minhas_tarefas_do_dia_no_postgres_inclui_vencidas_e_respeita_o_fuso", async () => {
    const { atendimento, fila, chega } = await preparar();
    const empresa = await fila("EMPRESA");
    const a1 = await chega(empresa, "EMPRESA"); // vence quinta 10h30
    const a2 = await chega(empresa, "EMPRESA");
    const a3 = await chega(empresa, "EMPRESA");
    const { tarefas } = atendimento.casosDeUso;
    const at = empresa.atendente;
    // Quinta 23h30 em São Paulo (sexta 02h30 UTC): ainda é quinta no fuso da operação.
    const venceQui2330 = new Date("2026-12-04T02:30:00.000Z");
    const venceSex0030 = new Date("2026-12-04T03:30:00.000Z");
    expect((await tarefas.concluir(a2.tarefaId, { proxima: { descricao: "Quinta à noite", vencimento: venceQui2330 } }, at, CTX)).ok).toBe(true);
    expect((await tarefas.concluir(a3.tarefaId, { proxima: { descricao: "Sexta", vencimento: venceSex0030 } }, at, CTX)).ok).toBe(true);

    // Quinta 22h em São Paulo: a1 já venceu, a2 vence hoje, a3 é amanhã.
    const qui22h = new Date("2026-12-04T01:00:00.000Z");
    const r = await tarefas.minhasDoDia(at, qui22h);
    expect(r.ok && r.valor.itens.map((i) => [i.lead.id, i.tarefa.prazoEstourado])).toEqual([
      [a1.leadId, true],
      [a2.leadId, false],
    ]);
    // Sexta 9h: tudo de quinta (vencido) mais a de sexta.
    const r2 = await tarefas.minhasDoDia(at, new Date("2026-12-04T12:00:00.000Z"));
    expect(r2.ok && r2.valor.total).toBe(3);
  });
});
