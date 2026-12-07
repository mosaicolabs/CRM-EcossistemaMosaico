import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import {
  ETAPA_ALTERADA,
  EXEMPLO_FICTICIO_ETAPAS_PADRAO,
  FUNIL_PADRAO_ID,
  RepositorioFunisPrisma,
  novoLead,
  type CategoriaBase,
  type Funil,
  type Jornada,
  type Lead,
} from "../../src/modules/atendimento/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { REQUEST_ID } from "./mundo.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria, infra.outbox_evento CASCADE`;
}

const AGORA = new Date("2026-12-03T12:00:00.000Z");
const etapaDe = (f: Funil, c: CategoriaBase) => f.etapas.find((e) => e.categoriaBase === c)!;

describe("atendimento.funis.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  const relogio = new RelogioFixo(AGORA);
  const repo = () => new RepositorioFunisPrisma(prisma);
  const uow = () => new UnidadeDeTrabalhoPrisma(prisma);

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
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    };
    await uow().executar(async (tx) => {
      await new RepositorioUsuariosPrisma(prisma).salvar(tx, u);
      return ok(null);
    });
    return u;
  }

  /** Lead de teste gravado pelo repositório (não há endpoint que crie leads nesta tarefa). */
  async function gravarLead(funil: Funil, jornada: Jornada, contaId: Id, responsavelId: Id | null = null): Promise<Lead> {
    const l = novoLead({ jornada, contaId, ofertaId: novoId(), responsavelId }, funil, relogio);
    if (!l.ok) throw new Error(l.erro.mensagem);
    await uow().executar(async (tx) => {
      await repo().salvarLead(tx, l.valor);
      return ok(null);
    });
    return l.valor;
  }

  async function preparar() {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio });
    const catalogo = criarComposicaoCatalogo(prisma, { relogio });
    const ceo = await semearUsuario("CEO");
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Interna teste", requestId: REQUEST_ID });
    if (!conta.ok) throw new Error(conta.erro.mensagem);
    const oferta = await catalogo.casosDeUso.ofertas.criar(ceo, { contaId: conta.valor.id, nome: "Oferta", jornada: "EMPRESA", requestId: REQUEST_ID });
    if (!oferta.ok) throw new Error(oferta.erro.mensagem);
    const campanha = await catalogo.casosDeUso.campanhas.criar(ceo, { ofertaId: oferta.valor.id, nome: "Campanha", requestId: REQUEST_ID });
    if (!campanha.ok) throw new Error(campanha.erro.mensagem);
    return { atendimento, ceo, contaId: conta.valor.id, campanhaId: campanha.valor.id };
  }

  it("seed_funil_padrao_e_precedencia_com_catalogo_real", async () => {
    const { atendimento, ceo, contaId, campanhaId } = await preparar();
    const padrao = await repo().buscarFunilPadrao();
    expect(padrao?.id).toBe(FUNIL_PADRAO_ID);
    expect(padrao?.etapas.map((e) => [e.id, e.categoriaBase, e.exemploFicticio])).toEqual(
      EXEMPLO_FICTICIO_ETAPAS_PADRAO.map((e) => [e.id, e.categoriaBase, true]),
    );
    const { funis: gerenciar } = atendimento.casosDeUso;
    const daConta = await gerenciar.criarProprio(ceo, { escopo: "CONTA", contaId, requestId: REQUEST_ID });
    const daCampanha = await gerenciar.criarProprio(ceo, { escopo: "CAMPANHA", campanhaId, requestId: REQUEST_ID });
    if (!daConta.ok || !daCampanha.ok) throw new Error("funil próprio não criado");
    // A conta do funil da campanha vem do catálogo.
    expect(daCampanha.valor.contaId).toBe(contaId);
    expect((await atendimento.funis.funilDe({ contaId, campanhaId })).ok && (await atendimento.funis.funilDe({ contaId, campanhaId }))).toMatchObject({
      valor: { id: daCampanha.valor.id },
    });
    const soConta = await atendimento.funis.funilDe({ contaId });
    expect(soConta.ok && soConta.valor.id).toBe(daConta.valor.id);
    const outra = await atendimento.funis.funilDe({ contaId: novoId() });
    expect(outra.ok && outra.valor.id).toBe(FUNIL_PADRAO_ID);
    // Unicidade no banco: um funil por conta.
    const repetido = await gerenciar.criarProprio(ceo, { escopo: "CONTA", contaId, requestId: REQUEST_ID });
    expect(!repetido.ok && repetido.erro.codigo).toBe("CONFLITO");
    expect(await prisma.funil.count()).toBe(3);
  });

  it("mover_perder_e_excluir_etapa_com_destino_no_postgres", async () => {
    const { atendimento, ceo, contaId } = await preparar();
    const padrao = (await repo().buscarFunilPadrao())!;
    const lead = await gravarLead(padrao, "EMPRESA", contaId);
    // Linha da jornada criada junto da base comum.
    expect(await prisma.leadEmpresa.count({ where: { leadId: lead.id } })).toBe(1);
    expect(await prisma.leadAfiliado.count()).toBe(0);

    const { etapas } = atendimento.casosDeUso;
    const semMotivo = await etapas.mover(lead.id, etapaDe(padrao, "PERDIDO").id, ceo, undefined, { requestId: REQUEST_ID });
    expect(!semMotivo.ok && semMotivo.erro.detalhes).toEqual({ campo: "motivo" });
    expect(await prisma.outboxEvento.count()).toBe(0);
    const perdido = await etapas.mover(lead.id, etapaDe(padrao, "PERDIDO").id, ceo, "Sem orçamento", { requestId: REQUEST_ID });
    expect(perdido.ok && perdido.valor.estado).toBe("PERDIDO");
    const evento = await prisma.outboxEvento.findFirstOrThrow({ where: { tipo: ETAPA_ALTERADA } });
    expect(Object.keys(evento.dados as object).sort()).toEqual(
      ["categoria", "categoriaAnterior", "contaId", "etapaAnteriorId", "etapaId", "funilId", "jornada", "leadId"].sort(),
    );
    expect(JSON.stringify(evento.dados)).not.toContain("orçamento");
    expect(await prisma.registroAuditoria.count({ where: { acao: "atendimento.lead_etapa_alterada", alvoId: lead.id } })).toBe(1);

    // Excluir a etapa PERDIDO (com o lead) exige destino do mesmo funil; os leads vão junto.
    const { funis: gerenciar } = atendimento.casosDeUso;
    const base = { funilId: FUNIL_PADRAO_ID, etapaId: etapaDe(padrao, "PERDIDO").id, requestId: REQUEST_ID };
    const semDestino = await gerenciar.excluirEtapa(ceo, base);
    expect(!semDestino.ok && semDestino.erro.detalhes).toEqual({ campo: "destinoEtapaId", motivo: "ETAPA_COM_LEADS_DESTINO" });
    const r = await gerenciar.excluirEtapa(ceo, { ...base, destinoEtapaId: etapaDe(padrao, "EM_ANDAMENTO").id });
    expect(r.ok && r.valor.leadsMovidos).toBe(1);
    expect(await prisma.etapa.count({ where: { id: base.etapaId } })).toBe(0);
    expect(await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } })).toMatchObject({
      etapaId: etapaDe(padrao, "EM_ANDAMENTO").id,
      motivoPerda: null,
    });
    expect(await prisma.outboxEvento.count({ where: { tipo: ETAPA_ALTERADA } })).toBe(2);
  });

  it("banco_recusa_etapa_de_outro_funil_e_jornada_trocada", async () => {
    const { atendimento, ceo, contaId } = await preparar();
    const padrao = (await repo().buscarFunilPadrao())!;
    const proprio = await atendimento.casosDeUso.funis.criarProprio(ceo, { escopo: "CONTA", contaId, requestId: REQUEST_ID });
    if (!proprio.ok) throw new Error(proprio.erro.mensagem);
    const lead = await gravarLead(padrao, "AFILIADO", contaId);
    // FK composta (etapaId, funilId): o lead não aponta para etapa de outro funil.
    await expect(
      prisma.$executeRaw`UPDATE atendimento.lead SET "etapaId" = ${etapaDe(proprio.valor, "NOVO").id}::uuid WHERE id = ${lead.id}::uuid`,
    ).rejects.toThrow();
    // A tabela de jornada só aceita a própria jornada.
    await expect(prisma.$executeRaw`INSERT INTO atendimento.lead_empresa ("leadId", jornada) VALUES (${lead.id}::uuid, 'EMPRESA')`).rejects.toThrow();
    await expect(prisma.$executeRaw`UPDATE atendimento.lead SET jornada = 'EMPRESA' WHERE id = ${lead.id}::uuid`).rejects.toThrow();
    // Um só funil padrão; escopo coerente.
    await expect(
      prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm") VALUES (${novoId()}::uuid, 'Outro', 'PADRAO', now(), now())`,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm") VALUES (${novoId()}::uuid, 'Sem conta', 'CONTA', now(), now())`,
    ).rejects.toThrow();
    // Etapa com lead não some por exclusão direta.
    await expect(prisma.etapa.delete({ where: { id: lead.etapaId } })).rejects.toThrow();
  });

  it("metricas_por_categoria_base_no_postgres_separadas_por_jornada", async () => {
    const { atendimento, ceo, contaId } = await preparar();
    const padrao = (await repo().buscarFunilPadrao())!;
    const emp = await gravarLead(padrao, "EMPRESA", contaId);
    await gravarLead(padrao, "EMPRESA", novoId());
    await gravarLead(padrao, "COMPRADOR_PARCEIRO", contaId);
    expect((await atendimento.casosDeUso.etapas.mover(emp.id, etapaDe(padrao, "GANHO").id, ceo, undefined, { requestId: REQUEST_ID })).ok).toBe(true);

    const todas = await atendimento.funis.metricasPorCategoria();
    expect(todas).toEqual([
      { jornada: "AFILIADO", porCategoria: { NOVO: 0, EM_ANDAMENTO: 0, GANHO: 0, PERDIDO: 0 }, total: 0 },
      { jornada: "EMPRESA", porCategoria: { NOVO: 1, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 }, total: 2 },
      { jornada: "COMPRADOR_PARCEIRO", porCategoria: { NOVO: 1, EM_ANDAMENTO: 0, GANHO: 0, PERDIDO: 0 }, total: 1 },
    ]);
    const filtrada = await atendimento.funis.metricasPorCategoria({ contaId, jornada: "EMPRESA" });
    expect(filtrada.find((m) => m.jornada === "EMPRESA")?.porCategoria).toEqual({ NOVO: 0, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 });
    expect(filtrada.find((m) => m.jornada === "COMPRADOR_PARCEIRO")?.total).toBe(0);
  });
});
