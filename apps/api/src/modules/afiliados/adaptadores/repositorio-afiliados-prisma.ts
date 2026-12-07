import type { Prisma, PrismaClient } from "@mosaico-crm/database";
import { novoId, type Id, type Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import { ConflitoDeUnicidade, type RepositorioAfiliados } from "../casos-de-uso/portas.js";
import type { AvaliacaoDoLead, EstadoAvaliacao, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";
import type { DecisaoDaAvaliacao, EntrevistaDaAvaliacao, TipoDecisao } from "../dominio/decisao.js";
import type { LiberacaoDaAvaliacao } from "../dominio/liberacao.js";
import {
  validarRegraNota,
  type NotaDaAvaliacao,
  type ParcelaNota,
  type PesosRegraNota,
  type RegraNota,
} from "../dominio/nota.js";

type Cliente = Prisma.TransactionClient;

/** Chave fixa do advisory lock que serializa o seed dos critérios (distinta das outras travas). */
const CHAVE_TRAVA_SEED_CRITERIOS = 7_310_501;
/** Chave do advisory lock que serializa a publicação de versões da regra da nota. */
const CHAVE_TRAVA_REGRAS_NOTA = 7_310_502;

const ORDEM_CRITERIOS = [{ ordem: "asc" as const }, { id: "asc" as const }];
const ORDEM_TRANSICOES = [{ ocorridoEm: "asc" as const }, { id: "asc" as const }];
/** Sequência gerada pelo banco: total e determinística, mesmo com o mesmo `calculadaEm`. */
const ORDEM_NOTAS = [{ sequencia: "asc" as const }];

function codigoPrisma(erro: unknown): string | undefined {
  if (typeof erro === "object" && erro !== null && "code" in erro && typeof erro.code === "string") {
    return erro.code;
  }
  return undefined;
}

/** Unicidade da regra (versão ou ativa): traduz o P2002 para a exceção da porta. */
async function traduzindoRegra(acao: () => Promise<unknown>): Promise<void> {
  try {
    await acao();
  } catch (erro) {
    if (codigoPrisma(erro) === "P2002") throw new ConflitoDeUnicidade(["regra"]);
    throw erro;
  }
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

/**
 * Lê o JSON das parcelas gravado. Quem grava é o domínio, mas o dado volta do banco: confere a forma
 * (campo, valor e pontos) e recusa o que não bate, sem ecoar o conteúdo.
 */
function paraParcelas(json: Prisma.JsonValue): ParcelaNota[] {
  if (!Array.isArray(json)) throw new Error("parcelas da nota inválidas no banco");
  return json.map((item) => {
    const p: Record<string, unknown> = typeof item === "object" && item !== null && !Array.isArray(item) ? item : {};
    if (typeof p["campo"] !== "string" || typeof p["valor"] !== "string" || !Number.isInteger(p["pontos"])) {
      throw new Error("parcela da nota inválida no banco");
    }
    return { campo: p["campo"], valor: p["valor"], pontos: p["pontos"] as number };
  });
}

interface LinhaRegra {
  id: string;
  versao: number;
  ativa: boolean;
  pesos: Prisma.JsonValue;
  bonusMorno: number;
  criadaEm: Date;
  criadaPor: string;
}

function paraRegra(l: LinhaRegra): RegraNota {
  // Pesos gravados passam pela mesma validação da escrita; um dado fora dela é erro de banco.
  const valida = validarRegraNota({ pesos: l.pesos as unknown as PesosRegraNota, bonusMorno: l.bonusMorno });
  if (!valida.ok) throw new Error("regra de nota inválida no banco");
  return {
    id: l.id as Id,
    versao: l.versao,
    ativa: l.ativa,
    pesos: valida.valor.pesos,
    bonusMorno: valida.valor.bonusMorno,
    criadaEm: l.criadaEm,
    criadaPor: l.criadaPor as Id,
  };
}

interface LinhaNota {
  id: string;
  avaliacaoId: string;
  regraId: string;
  regraVersao: number;
  total: number;
  parcelas: Prisma.JsonValue;
  calculadaEm: Date;
  atorId: string;
}

function paraNota(l: LinhaNota): NotaDaAvaliacao {
  return {
    id: l.id as Id,
    avaliacaoId: l.avaliacaoId as Id,
    regraId: l.regraId as Id,
    regraVersao: l.regraVersao,
    total: l.total,
    parcelas: paraParcelas(l.parcelas),
    calculadaEm: l.calculadaEm,
    atorId: l.atorId as Id,
  };
}

const ORDEM_SEQUENCIA = [{ sequencia: "asc" as const }];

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

  async travarAvaliacaoPorLead(tx: Transacao, leadId: Id): Promise<AvaliacaoDoLead | null> {
    // Trava a linha até o fim da transação: a segunda decisão espera e lê o estado já gravado.
    const linhas = await obterTx(tx).$queryRaw<LinhaAvaliacao[]>`
      SELECT id, "leadId", estado::text AS estado, "criadoEm", "atualizadoEm"
      FROM afiliados.avaliacao
      WHERE "leadId" = ${leadId}::uuid
      FOR UPDATE`;
    const l = linhas[0];
    return l ? paraAvaliacao(l) : null;
  }

  async inserirEntrevista(tx: Transacao, e: EntrevistaDaAvaliacao): Promise<void> {
    await obterTx(tx).entrevista.create({
      data: {
        id: e.id,
        avaliacaoId: e.avaliacaoId,
        realizadaEm: e.realizadaEm,
        entrevistadorId: e.entrevistadorId,
        anotacoes: e.anotacoes,
        registradaEm: e.registradaEm,
      },
    });
  }

  async listarEntrevistas(avaliacaoId: Id, tx?: Transacao): Promise<EntrevistaDaAvaliacao[]> {
    const linhas = await this.c(tx).entrevista.findMany({ where: { avaliacaoId }, orderBy: ORDEM_SEQUENCIA });
    return linhas.map((l) => ({
      id: l.id as Id,
      avaliacaoId: l.avaliacaoId as Id,
      realizadaEm: l.realizadaEm,
      entrevistadorId: l.entrevistadorId as Id,
      anotacoes: l.anotacoes,
      registradaEm: l.registradaEm,
    }));
  }

  async inserirDecisao(tx: Transacao, d: DecisaoDaAvaliacao): Promise<void> {
    await obterTx(tx).decisao.create({
      data: {
        id: d.id,
        avaliacaoId: d.avaliacaoId,
        tipo: d.tipo,
        motivo: d.motivo,
        atorId: d.atorId,
        decididaEm: d.decididaEm,
        direcionamentos: { create: d.contaIds.map((contaId) => ({ id: novoId(), contaId })) },
      },
    });
  }

  async inserirLiberacao(tx: Transacao, l: LiberacaoDaAvaliacao): Promise<void> {
    // P2002 (uma liberação por avaliação) vira `ConflitoDeUnicidade`, tratada no caso de uso.
    await traduzindo(() =>
      obterTx(tx).liberacao.create({
        data: { id: l.id, avaliacaoId: l.avaliacaoId, confirmadaPor: l.confirmadaPor, confirmadaEm: l.confirmadaEm, observacao: l.observacao },
      }),
    );
  }

  async buscarLiberacao(avaliacaoId: Id, tx?: Transacao): Promise<LiberacaoDaAvaliacao | null> {
    const l = await this.c(tx).liberacao.findUnique({ where: { avaliacaoId } });
    if (!l) return null;
    return {
      id: l.id as Id,
      avaliacaoId: l.avaliacaoId as Id,
      confirmadaPor: l.confirmadaPor as Id,
      confirmadaEm: l.confirmadaEm,
      observacao: l.observacao,
    };
  }

  async listarDecisoes(avaliacaoId: Id, tx?: Transacao): Promise<DecisaoDaAvaliacao[]> {
    const linhas = await this.c(tx).decisao.findMany({
      where: { avaliacaoId },
      orderBy: ORDEM_SEQUENCIA,
      include: { direcionamentos: { orderBy: { contaId: "asc" } } },
    });
    return linhas.map((l) => ({
      id: l.id as Id,
      avaliacaoId: l.avaliacaoId as Id,
      tipo: l.tipo as TipoDecisao,
      motivo: l.motivo,
      contaIds: l.direcionamentos.map((x) => x.contaId as Id),
      atorId: l.atorId as Id,
      decididaEm: l.decididaEm,
    }));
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

  async buscarRegraAtiva(tx?: Transacao): Promise<RegraNota | null> {
    const l = await this.c(tx).regraNota.findFirst({ where: { ativa: true } });
    return l ? paraRegra(l) : null;
  }

  async listarRegras(tx?: Transacao): Promise<RegraNota[]> {
    const linhas = await this.c(tx).regraNota.findMany({ orderBy: { versao: "desc" } });
    return linhas.map(paraRegra);
  }

  async inserirRegra(tx: Transacao, r: RegraNota): Promise<void> {
    await traduzindoRegra(() =>
      obterTx(tx).regraNota.create({
        data: {
          id: r.id,
          versao: r.versao,
          ativa: r.ativa,
          pesos: r.pesos as unknown as Prisma.InputJsonValue,
          bonusMorno: r.bonusMorno,
          criadaEm: r.criadaEm,
          criadaPor: r.criadaPor,
        },
      }),
    );
  }

  async desativarRegra(tx: Transacao, id: Id): Promise<void> {
    await obterTx(tx).regraNota.update({ where: { id }, data: { ativa: false } });
  }

  async travarRegras(tx: Transacao): Promise<void> {
    await obterTx(tx).$executeRaw`SELECT pg_advisory_xact_lock(${CHAVE_TRAVA_REGRAS_NOTA})`;
  }

  async inserirNota(tx: Transacao, n: NotaDaAvaliacao): Promise<void> {
    await obterTx(tx).notaAvaliacao.create({
      data: {
        id: n.id,
        avaliacaoId: n.avaliacaoId,
        regraId: n.regraId,
        regraVersao: n.regraVersao,
        total: n.total,
        parcelas: n.parcelas as unknown as Prisma.InputJsonValue,
        calculadaEm: n.calculadaEm,
        atorId: n.atorId,
      },
    });
  }

  async listarNotas(avaliacaoId: Id, tx?: Transacao): Promise<NotaDaAvaliacao[]> {
    const linhas = await this.c(tx).notaAvaliacao.findMany({ where: { avaliacaoId }, orderBy: ORDEM_NOTAS });
    return linhas.map(paraNota);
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
