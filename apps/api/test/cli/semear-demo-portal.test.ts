import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, RelogioFixo } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { executarCliSemearDemo } from "../../src/cli/semear-demo-portal.js";
import { criarComposicaoAtendimento, criarComposicaoCatalogo } from "../../src/composicao.js";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { RepositorioUsuariosPrisma, type Usuario } from "../../src/modules/acesso/index.js";
import { REQUEST_ID } from "../atendimento/mundo.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const relogio = new RelogioFixo(QUI_10H);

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

/** CEO ativo, funil padrão e fila reserva; com `catalogo`, também o seed do catálogo (contas de parceiro). */
async function prepararMundo({ catalogo }: { catalogo: boolean }): Promise<void> {
  const id = novoId();
  const ceo: Usuario = {
    id,
    idExterno: `user_${id.slice(0, 8)}`,
    email: `${id.slice(0, 8)}@exemplo.test`,
    nome: "Nome de Teste",
    perfil: "CEO",
    estado: "ATIVO",
    contasNaCarteira: [],
    criadoEm: QUI_10H,
    atualizadoEm: QUI_10H,
  };
  await new UnidadeDeTrabalhoPrisma(prisma).executar(async (tx) => {
    await new RepositorioUsuariosPrisma(prisma).salvar(tx, ceo);
    return { ok: true, valor: null };
  });
  const atendimento = criarComposicaoAtendimento(prisma, { relogio });
  const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  if (catalogo) {
    const seed = await criarComposicaoCatalogo(prisma, { relogio }).semearCatalogo.executar({ requestId: REQUEST_ID });
    if (!seed.ok) throw new Error(seed.erro.mensagem);
  }
}

/** Contagens do que o CLI cria. Só números: nada de nome, telefone ou e-mail. */
async function contar() {
  return {
    ofertas: await prisma.oferta.count({ where: { jornada: "COMPRADOR_PARCEIRO" } }),
    campanhas: await prisma.campanha.count(),
    nichos: await prisma.nicho.count(),
    chaves: await prisma.chaveFormulario.count({ where: { estado: "ATIVA" } }),
    filas: await prisma.fila.count({ where: { nome: { startsWith: "EXEMPLO FICTÍCIO" } } }),
    leads: await prisma.lead.count({ where: { jornada: "COMPRADOR_PARCEIRO" } }),
    entregues: await prisma.lead.count({ where: { jornada: "COMPRADOR_PARCEIRO", entregueEm: { not: null } } }),
    recibos: await prisma.idempotencia.count(),
  };
}

describe("cli.semear-demo-portal", () => {
  beforeEach(limpar);

  it("demo_recusa_producao", async () => {
    const saida: string[] = [];
    let abriuBanco = false;
    const codigo = await executarCliSemearDemo(
      { NODE_ENV: "production", DATABASE_URL: "postgresql://nao-deve-ser-usado@127.0.0.1:1/x" },
      (t) => saida.push(t),
      {
        criarPrisma: () => {
          abriuBanco = true;
          throw new Error("não deveria abrir o banco");
        },
      },
    );
    expect(codigo).toBe(1);
    expect(abriuBanco).toBe(false);
    expect(saida.join("\n")).toMatch(/NODE_ENV=production/);
  });

  it("demo_idempotente", async () => {
    await prepararMundo({ catalogo: true });
    const env = { NODE_ENV: "test", DATABASE_URL: urlDoBancoDeTeste() };

    const saida1: string[] = [];
    expect(await executarCliSemearDemo(env, (t) => saida1.push(t))).toBe(0);
    const depois1 = await contar();
    // 3 contas de parceiro x (1 oferta, 1 campanha, 1 nicho, 1 chave ativa, 1 fila EXEMPLO) e 6 leads cada.
    expect(depois1).toEqual({
      ofertas: 3,
      campanhas: 3,
      nichos: 3,
      chaves: 3,
      filas: 3,
      leads: 18,
      entregues: 9,
      recibos: 18,
    });

    const saida2: string[] = [];
    expect(await executarCliSemearDemo(env, (t) => saida2.push(t))).toBe(0);
    expect(await contar()).toEqual(depois1);

    const tudo = [...saida1, ...saida2].join("\n");
    expect(tudo).not.toMatch(/example\.com|90000|EXEMPLO FICTÍCIO Lead|@/);
  });

  it("demo_sem_conta_de_parceiro_pula_sem_criar_conta", async () => {
    await prepararMundo({ catalogo: false });
    const saida: string[] = [];
    expect(await executarCliSemearDemo({ NODE_ENV: "test", DATABASE_URL: urlDoBancoDeTeste() }, (t) => saida.push(t))).toBe(0);
    expect(saida.join("\n")).toMatch(/pulada/);
    expect(await prisma.conta.count({ where: { tipo: "PARCEIRO" } })).toBe(0);
    expect(await contar()).toMatchObject({ ofertas: 0, leads: 0, entregues: 0 });
  });
});
