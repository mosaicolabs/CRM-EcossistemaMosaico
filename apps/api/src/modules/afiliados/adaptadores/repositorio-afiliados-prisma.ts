import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import type { Id, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade, type RepositorioAfiliados } from "../casos-de-uso/portas.js";
import type { AvaliacaoDoLead, EstadoAvaliacao, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";

type Cliente = Prisma.TransactionClient;

/** Chave fixa do advisory lock que serializa o seed dos critérios (distinta das outras travas). */
const CHAVE_TRAVA_SEED_CRITERIOS = 7_310_501;

const ORDEM_CRITERIOS = [{ ordem: "asc" as const }, { id: "asc" as const }];
const ORDEM_TRANSICOES = [{ ocorridoEm: "asc" as const }, { id: "asc" as const }];

function codigoPrisma(erro: unknown): string | undefined {
  if (typeof erro === "object" && erro !== null && "code" in erro && typeof erro.code === "string") {
    return erro.code;
  }
  return undefined;
}

/** Traduz só a unicidade (P2002) para a exceção da porta. Demais erros seguem para cima. */
async function traduzindo(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    if (codigoPrisma(erro) === "P2002") throw new ConflitoDeUnicidade(["leadId"]);
    throw erro;
  }
}

interface LinhaCriterio {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  ordem: number;
  criadoEm: Date;
  atualizadoEm: Date;
}

function paraCriterio(l: LinhaCriterio): Criterio {
  return {
    id: l.id as Id,
    nome: l.nome,
    descricao: l.descricao,
    ativo: l.ativo,
    ordem: l.ordem,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

interface LinhaAvaliacao {
  id: string;
  leadId: string;
  estado: EstadoAvaliacao;
  criadoEm: Date;
  atualizadoEm: Date;
}

function paraAvaliacao(l: LinhaAvaliacao): AvaliacaoDoLead {
  return {
    id: l.id as Id,
    leadId: l.leadId as Id,
    estado: l.estado,
    criadoEm: l.criadoEm,
    atualizadoEm: l.atualizadoEm,
  };
}

interface LinhaTransicao {
  id: string;
  avaliacaoId: string;
  de: EstadoAvaliacao | null;
  para: EstadoAvaliacao;
  atorId: string;
  ocorridoEm: Date;
}

function paraTransicao(l: LinhaTransicao): TransicaoDaAvaliacao {
  return {
    id: l.id as Id,
    avaliacaoId: l.avaliacaoId as Id,
    de: l.de,
    para: l.para,
    atorId: l.atorId as Id,
    ocorridoEm: l.ocorridoEm,
  };
}

interface LinhaMarcacao {
  id: string;
  avaliacaoId: string;
  criterioId: string;
  valor: ValorMarcacao;
  observacao: string | null;
  atorId: string;
  atualizadoEm: Date;
}

function paraMarcacao(l: LinhaMarcacao): MarcacaoDoCriterio {
  return {
    id: l.id as Id,
    avaliacaoId: l.avaliacaoId as Id,
    criterioId: l.criterioId as Id,
    valor: l.valor,
    observacao: l.observacao,
    atorId: l.atorId as Id,
    atualizadoEm: l.atualizadoEm,
  };
}

/** Repositório Prisma do módulo `afiliados` (schema `afiliados`). Escritas aceitam `tx`. */
export class RepositorioAfiliadosPrisma implements RepositorioAfiliados {
  constructor(private readonly prisma: PrismaClient) {}

  private c(tx?: Transacao): Cliente {
    return tx ? obterTx(tx) : (this.prisma as unknown as Cliente);
  }

  async buscarCriterio(id: Id, tx?: Transacao): Promise<Criterio | null> {
    const l = await this.c(tx).criterio.findUnique({ where: { id } });
    return l ? paraCriterio(l) : null;
  }

  async listarCriterios(opcoes: { incluirInativos: boolean }, tx?: Transacao): Promise<Criterio[]> {
    const linhas = await this.c(tx).criterio.findMany({
      where: opcoes.incluirInativos ? {} : { ativo: true },
      orderBy: ORDEM_CRITERIOS,
    });
    return linhas.map(paraCriterio);
  }

  async contarCriterios(tx?: Transacao): Promise<number> {
    return this.c(tx).criterio.count();
  }

  async salvarCriterio(tx: Transacao, criterio: Criterio): Promise<void> {
    const dados = {
      nome: criterio.nome,
      descricao: criterio.descricao,
      ativo: criterio.ativo,
      ordem: criterio.ordem,
      criadoEm: criterio.criadoEm,
      atualizadoEm: criterio.atualizadoEm,
    };
    await obterTx(tx).criterio.upsert({
      where: { id: criterio.id },
      create: { id: criterio.id, ...dados },
      update: dados,
    });
  }

  async travarSeed(tx: Transacao): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_SEED_CRITERIOS})`;
  }

  async buscarAvaliacaoPorLead(leadId: Id, tx?: Transacao): Promise<AvaliacaoDoLead | null> {
    const l = await this.c(tx).avaliacao.findUnique({ where: { leadId } });
    return l ? paraAvaliacao(l) : null;
  }

  async inserirAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void> {
    await traduzindo(() =>
      obterTx(tx).avaliacao.create({
        data: {
          id: avaliacao.id,
          leadId: avaliacao.leadId,
          estado: avaliacao.estado,
          criadoEm: avaliacao.criadoEm,
          atualizadoEm: avaliacao.atualizadoEm,
        },
      }),
    );
  }

  async atualizarAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void> {
    await obterTx(tx).avaliacao.update({
      where: { id: avaliacao.id },
      data: { estado: avaliacao.estado, atualizadoEm: avaliacao.atualizadoEm },
    });
  }

  async registrarTransicao(tx: Transacao, t: TransicaoDaAvaliacao): Promise<void> {
    await obterTx(tx).transicaoAvaliacao.create({
      data: {
        id: t.id,
        avaliacaoId: t.avaliacaoId,
        de: t.de,
        para: t.para,
        atorId: t.atorId,
        ocorridoEm: t.ocorridoEm,
      },
    });
  }

  async listarTransicoes(avaliacaoId: Id, tx?: Transacao): Promise<TransicaoDaAvaliacao[]> {
    const linhas = await this.c(tx).transicaoAvaliacao.findMany({
      where: { avaliacaoId },
      orderBy: ORDEM_TRANSICOES,
    });
    return linhas.map(paraTransicao);
  }

  async listarMarcacoes(avaliacaoId: Id, tx?: Transacao): Promise<MarcacaoDoCriterio[]> {
    const linhas = await this.c(tx).marcacaoCriterio.findMany({ where: { avaliacaoId } });
    return linhas.map(paraMarcacao);
  }

  async salvarMarcacao(tx: Transacao, m: MarcacaoDoCriterio): Promise<void> {
    const dados = {
      valor: m.valor,
      observacao: m.observacao,
      atorId: m.atorId,
      atualizadoEm: m.atualizadoEm,
    };
    await obterTx(tx).marcacaoCriterio.upsert({
      where: { avaliacaoId_criterioId: { avaliacaoId: m.avaliacaoId, criterioId: m.criterioId } },
      create: { id: m.id, avaliacaoId: m.avaliacaoId, criterioId: m.criterioId, ...dados },
      update: dados,
    });
  }
}
