import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarComposicaoAtendimento } from "../../src/composicao.js";
import { FUNIL_PADRAO_ID, RepositorioTrabalhoPrisma, type Jornada } from "../../src/modules/atendimento/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { REQUEST_ID } from "./mundo.js";

/** Busca de contatos no PostgreSQL (plano 004, Tarefa G): o filtro roda no banco, por jornada e escopo. */
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.contato_lead, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.nota_lead, atendimento.movimento_lead, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.seed_aplicado, infra.outbox_evento CASCADE`;
}

const AGORA = new Date("2026-12-03T12:00:00.000Z");

/** Lead de teste com a linha da jornada e o contato (EXEMPLO FICTÍCIO). */
async function gravar(
  dados: {
    jornada: Jornada;
    contaId: Id;
    nome: string;
    empresa?: string;
    cidade?: string;
    uf?: string;
    telefone?: string;
    email?: string;
  },
  etapaId: string,
): Promise<Id> {
  const id = novoId();
  await prisma.lead.create({
    data: {
      id,
      jornada: dados.jornada,
      contaId: dados.contaId,
      ofertaId: novoId(),
      funilId: FUNIL_PADRAO_ID,
      etapaId,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    },
  });
  if (dados.jornada === "EMPRESA") {
    await prisma.leadEmpresa.create({ data: { leadId: id, jornada: "EMPRESA", nome: dados.nome, empresa: dados.empresa ?? "Empresa Exemplo" } });
  } else if (dados.jornada === "AFILIADO") {
    await prisma.leadAfiliado.create({ data: { leadId: id, jornada: "AFILIADO", nome: dados.nome, cidade: dados.cidade ?? null, uf: dados.uf ?? null } });
  } else {
    await prisma.leadComprador.create({ data: { leadId: id, jornada: "COMPRADOR_PARCEIRO", nome: dados.nome } });
  }
  if (dados.telefone || dados.email) {
    await prisma.contatoLead.create({
      data: { leadId: id, jornada: dados.jornada, contaId: dados.contaId, telefone: dados.telefone ?? null, email: dados.email ?? null },
    });
  }
  return id as Id;
}

describe("atendimento.contatos.integracao (PostgreSQL)", () => {
  beforeEach(limpar);

  it("busca_filtra_no_banco_por_nome_email_e_telefone_sem_misturar_jornadas", async () => {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio: new RelogioFixo(AGORA) });
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const etapa = await prisma.etapa.findFirstOrThrow({ where: { funilId: FUNIL_PADRAO_ID, categoriaBase: "NOVO" } });
    const conta = novoId() as Id;

    const maria = await gravar({ jornada: "EMPRESA", contaId: conta, nome: "Maria Silva", telefone: "5521988887777", email: "maria@exemplo.test" }, etapa.id);
    await gravar({ jornada: "EMPRESA", contaId: conta, nome: "Joao Souza", telefone: "5521977776666" }, etapa.id);
    await gravar({ jornada: "AFILIADO", contaId: conta, nome: "Maria Afiliada", cidade: "Cidade Exemplo", uf: "RJ" }, etapa.id);

    const repo = new RepositorioTrabalhoPrisma(prisma);
    const tudo = { tipo: "TUDO" as const };
    const pagina = { limite: 20, deslocamento: 0 };
    const ids = async (busca: string) =>
      (await repo.buscarContatos({ jornada: "EMPRESA", busca }, tudo, pagina)).itens.map((l) => l.leadId);

    // Nome: sem diferenciar maiúsculas; a jornada AFILIADO com o mesmo nome não entra.
    expect(await ids("maria")).toEqual([maria]);
    // E-mail (guardado em minúsculas) e telefone (dígitos com 55, busca por trecho).
    expect(await ids("MARIA@exemplo")).toEqual([maria]);
    expect(await ids("88887777")).toEqual([maria]);
    expect(await ids("ninguem exemplo")).toEqual([]);

    const linha = (await repo.buscarContatos({ jornada: "EMPRESA", busca: "maria" }, tudo, pagina)).itens[0]!;
    expect(linha).toMatchObject({ nome: "Maria Silva", empresa: "Empresa Exemplo", etapaNome: expect.any(String), categoriaBase: "NOVO" });
    expect(linha).not.toHaveProperty("telefone");
    expect(linha).not.toHaveProperty("email");
  });

  it("busca_com_percentual_sublinhado_e_barra_nao_casa_todos", async () => {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio: new RelogioFixo(AGORA) });
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const etapa = await prisma.etapa.findFirstOrThrow({ where: { funilId: FUNIL_PADRAO_ID, categoriaBase: "NOVO" } });
    const conta = novoId() as Id;
    await gravar({ jornada: "EMPRESA", contaId: conta, nome: "Maria Silva", telefone: "5521988887777", email: "maria@exemplo.test" }, etapa.id);
    await gravar({ jornada: "EMPRESA", contaId: conta, nome: "Joao Souza", telefone: "5521977776666", email: "joao@exemplo.test" }, etapa.id);

    const repo = new RepositorioTrabalhoPrisma(prisma);
    const pagina = { limite: 20, deslocamento: 0 };
    const total = async (busca: string) => (await repo.buscarContatos({ jornada: "EMPRESA", busca }, { tipo: "TUDO" }, pagina)).total;

    // Curingas do LIKE são texto literal: nenhum deles casa os dois leads.
    expect(await total("%")).toBe(0);
    expect(await total("_")).toBe(0);
    expect(await total("\\")).toBe(0);
    expect(await total("Mar%")).toBe(0);
    expect(await total("a_")).toBe(0);
    // O texto de verdade continua casando.
    expect(await total("Maria")).toBe(1);
  });

  it("visibilidade_de_conta_recorta_no_banco", async () => {
    const atendimento = criarComposicaoAtendimento(prisma, { relogio: new RelogioFixo(AGORA) });
    const semeado = await atendimento.semearAtendimento.executar({ requestId: REQUEST_ID, exemploFicticio: true });
    if (!semeado.ok) throw new Error(semeado.erro.mensagem);
    const etapa = await prisma.etapa.findFirstOrThrow({ where: { funilId: FUNIL_PADRAO_ID, categoriaBase: "NOVO" } });
    const contaA = novoId() as Id;
    const contaB = novoId() as Id;
    const daA = await gravar({ jornada: "COMPRADOR_PARCEIRO", contaId: contaA, nome: "Comprador A" }, etapa.id);
    await gravar({ jornada: "COMPRADOR_PARCEIRO", contaId: contaB, nome: "Comprador B" }, etapa.id);

    const repo = new RepositorioTrabalhoPrisma(prisma);
    const pagina = { limite: 20, deslocamento: 0 };
    const daCarteira = await repo.buscarContatos({ jornada: "COMPRADOR_PARCEIRO" }, { tipo: "CONTAS", contaIds: [contaA] }, pagina);
    expect(daCarteira.itens.map((l) => l.leadId)).toEqual([daA]);
    expect(daCarteira.total).toBe(1);
    // Escopo de outra jornada não traz nada, mesmo com a conta certa.
    const outraJornada = await repo.buscarContatos({ jornada: "EMPRESA" }, { tipo: "CONTAS", contaIds: [contaA] }, pagina);
    expect(outraJornada.total).toBe(0);
  });
});
