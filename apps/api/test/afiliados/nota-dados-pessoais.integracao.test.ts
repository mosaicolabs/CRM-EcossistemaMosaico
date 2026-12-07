/**
 * Dado pessoal na nota, no PostgreSQL de teste (`crm_teste`), plano 005, Tarefa B (correção). Um lead
 * AFILIADO entra pela entrada real do atendimento, com nome, telefone, e-mail, cidade e indicação.
 * A leitura da nota (leitor real sobre a leitura pública do atendimento) só pode devolver os campos
 * fechados e o sinal "morno". EXEMPLO FICTÍCIO: nomes e contatos de teste, sem dado real.
 */
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import { ContasDeParceiroEmMemoria } from "../../src/modules/afiliados/testes/index.js";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { AuditoriaPrisma, RepositorioUsuariosPrisma, type Perfil, type Usuario } from "../../src/modules/acesso/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  LeitorDeAfiliadoPorAtendimento,
  RegrasNota,
  RepositorioAfiliadosPrisma,
  type DependenciasAfiliados,
  SistemaComercialManual,
} from "../../src/modules/afiliados/index.js";
import { RepositorioFunisPrisma } from "../../src/modules/atendimento/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { PRAZO_30_MIN, SEG_A_SEX_8_18 } from "../atendimento/mundo.js";
import { PESOS_TESTE } from "./mundo.js";

const REQUEST_ID = "req-nota-dados-integracao-1";
const CTX = { requestId: REQUEST_ID };
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const PESSOAIS = ["Pessoa Exemplo", "Cidade Exemplo", "21999990001", "pessoa@exemplo.test", "Indicação Exemplo"];
const CAMPOS_FECHADOS = ["comoConheceu", "interesse", "pagamento", "segmentos", "vendas"];

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE afiliados.nota_avaliacao, afiliados.regra_nota, afiliados.marcacao_criterio, afiliados.transicao_avaliacao, afiliados.avaliacao, afiliados.criterio, captacao.atribuicao, captacao.idempotencia, captacao.recibo, atendimento.nota_lead, atendimento.movimento_lead, atendimento.historico_lead, atendimento.possivel_mesmo_contato, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, atendimento.seed_aplicado, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, catalogo.seed_aplicado, acesso.usuario_conta, acesso.usuario, auditoria.registro_auditoria, infra.outbox_evento CASCADE`;
});

/** CEO, funil padrão, uma fila AFILIADO com um atendente (EXEMPLO FICTÍCIO), como no teste de trabalho. */
async function preparar() {
  const relogio = new RelogioFixo(QUI_10H);
  const uow = () => new UnidadeDeTrabalhoPrisma(prisma);
  const atendimento = criarComposicaoAtendimento(prisma, { relogio });
  const catalogo = criarComposicaoCatalogo(prisma, { relogio });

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
    await uow().executar(async (tx) => {
      await new RepositorioUsuariosPrisma(prisma).salvar(tx, u);
      return ok(null);
    });
    return u;
  }

  const ceo = await semearUsuario("CEO");
  const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  const { filas, atendentes } = atendimento.casosDeUso;

  const conta = await catalogo.casosDeUso.contas.criar(ceo, { tipo: "INTERNA", nome: "Conta AFILIADO", requestId: REQUEST_ID });
  if (!conta.ok) throw new Error(conta.erro.mensagem);
  const contaId = conta.valor.id as Id;
  const f = await filas.criar(ceo, { nome: "Fila AFILIADO", jornada: "AFILIADO", contas: [contaId], requestId: REQUEST_ID });
  if (!f.ok) throw new Error(f.erro.mensagem);
  const filaId = f.valor.id;
  const atendente = await semearUsuario("ATENDENTE");
  for (const r of [
    await filas.definirHorario(ceo, { filaId, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
    await filas.definirPrazo(ceo, { filaId, minutos: PRAZO_30_MIN, requestId: REQUEST_ID }),
    await filas.ativar(ceo, { filaId, requestId: REQUEST_ID }),
    await atendentes.definirHorarioTrabalho(ceo, { usuarioId: atendente.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
    await atendentes.alterarDisponibilidade(atendente, { disponivel: true, requestId: REQUEST_ID }),
    await filas.adicionarMembro(ceo, { filaId, usuarioId: atendente.id, requestId: REQUEST_ID }),
  ]) {
    if (!r.ok) throw new Error(r.erro.mensagem);
  }

  /** Lead AFILIADO pela entrada do atendimento, com os pessoais de teste. */
  async function chega(): Promise<Id> {
    const r = await uow().executar((tx) =>
      atendimento.entradaDeLeads.registrar(
        tx,
        {
          contaId,
          ofertaId: novoId(),
          campanhaId: null,
          nichoId: null,
          filaId,
          contato: { telefone: "21999990001", email: "pessoa@exemplo.test" },
          detalhes: {
            jornada: "AFILIADO",
            nome: "Pessoa Exemplo",
            cidade: "Cidade Exemplo",
            uf: "RJ",
            vendas: "atual",
            segmentos: ["comercio", "industria"],
            frente: "free",
            pagamento: "mei",
            comoConheceu: "indicacao",
            indicacao: "Indicação Exemplo",
            interesse: { produto: "free", origem: "seu-produto", em: QUI_10H },
          } as never,
          referenciaId: novoId(),
        },
        relogio.agora(),
        CTX,
      ),
    );
    if (!r.ok) throw new Error(r.erro.mensagem);
    return r.valor.leadId as Id;
  }

  const deps: DependenciasAfiliados = {
    uow: uow(),
    repo: new RepositorioAfiliadosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(atendimento.leitorDeLeads),
    outbox: new OutboxPrisma(),
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasDeParceiroEmMemoria(),
    relogio,
  };
  return { ceo, chega, deps, funis: new RepositorioFunisPrisma(prisma) };
}

describe("nota e dado pessoal (PostgreSQL de teste, leitor real)", () => {
  it("leitura_da_nota_no_banco_so_devolve_campos_fechados", async () => {
    const { ceo, chega, deps, funis } = await preparar();
    const leadId = await chega();

    // A linha tem os pessoais: o teste não é vazio.
    const linha = await prisma.leadAfiliado.findUniqueOrThrow({ where: { leadId } });
    expect(linha).toMatchObject({ nome: "Pessoa Exemplo", cidade: "Cidade Exemplo", indicacao: "Indicação Exemplo" });

    // Repositório do atendimento: só os campos fechados e o sinal.
    const direto = await funis.buscarDadosAfiliado(leadId);
    expect(direto && Object.keys(direto).sort()).toEqual(CAMPOS_FECHADOS);

    // Leitor real da nota: as chaves e os valores, sem nada pessoal.
    const lido = await deps.leitor.lerDadosNota(ceo, leadId);
    expect(lido).toEqual({
      ok: true,
      valor: { vendas: "atual", segmentos: ["comercio", "industria"], pagamento: "mei", comoConheceu: "indicacao", interesse: true },
    });
    if (!lido.ok) throw new Error("setup");
    expect(Object.keys(lido.valor).sort()).toEqual(CAMPOS_FECHADOS);
    for (const pessoal of PESSOAIS) expect(JSON.stringify(lido.valor)).not.toContain(pessoal);

    // A nota gravada com a regra ativa também não carrega nada disso.
    await new RegrasNota(deps).publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID);
    const aberta = await new Avaliacao(deps).abrir(ceo, leadId, REQUEST_ID);
    if (!aberta.ok) throw new Error("setup");
    const texto = JSON.stringify(aberta.valor.notas);
    for (const pessoal of PESSOAIS) expect(texto).not.toContain(pessoal);
    const trilha = JSON.stringify(await prisma.registroAuditoria.findMany({ where: { acao: "nota_calculada" } }));
    expect(trilha).toContain("nota_calculada");
    for (const pessoal of PESSOAIS) expect(trilha).not.toContain(pessoal);
  });
});
