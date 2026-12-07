import { conflito, falha, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { Nota, type NotaCalculada, type NotaDaAvaliacao, type ParcelaNota, type RegraNota } from "../dominio/nota.js";
import {
  LIMITE_OBSERVACAO,
  estadoMarcavel,
  type AvaliacaoDoLead,
  type EstadoAvaliacao,
  type TransicaoDaAvaliacao,
  type ValorMarcacao,
} from "../dominio/avaliacao.js";
import type { TipoDecisao } from "../dominio/decisao.js";
import { auditar, naoEncontrado } from "./comum.js";
import { ConflitoDeUnicidade, type AtorAfiliados, type DependenciasAfiliados, type RepositorioAfiliados } from "./portas.js";

export interface MarcacaoResumo {
  criterioId: Id;
  criterioNome: string;
  criterioAtivo: boolean;
  valor: ValorMarcacao;
  observacao: string | null;
  atualizadoEm: Date;
}

/** Uma nota gravada: a versão da regra usada, o total, a explicação e quando foi calculada. */
export interface NotaResumo {
  id: Id;
  regraVersao: number;
  total: number;
  parcelas: ParcelaNota[];
  calculadaEm: Date;
  atorId: Id;
}

/** Entrevista registrada (D10). As anotações são texto livre: só para quem avalia, nunca em log. */
export interface EntrevistaResumo {
  id: Id;
  realizadaEm: Date;
  entrevistadorId: Id;
  anotacoes: string;
  registradaEm: Date;
}

/** Decisão ou reabertura, com o motivo e o direcionamento (contas de parceiro, só na aprovação). */
export interface DecisaoResumo {
  id: Id;
  tipo: TipoDecisao;
  motivo: string | null;
  contaIds: Id[];
  atorId: Id;
  decididaEm: Date;
}

export interface AvaliacaoResumo {
  id: Id;
  leadId: Id;
  estado: EstadoAvaliacao;
  criadoEm: Date;
  atualizadoEm: Date;
  /** Na ordem dos critérios. Marcações de critérios desativados continuam aqui, com `criterioAtivo: false`. */
  marcacoes: MarcacaoResumo[];
  historico: TransicaoDaAvaliacao[];
  /** Notas em ordem cronológica. A última é a vigente; lista vazia = nota pendente (sem regra ativa). */
  notas: NotaResumo[];
  /** Entrevistas na ordem de registro. */
  entrevistas: EntrevistaResumo[];
  /** Decisões e reaberturas em ordem cronológica. A última é a atual. */
  decisoes: DecisaoResumo[];
  /** Liberação confirmada pelo CEO (Tarefa D), se houver. Nula antes de liberar. */
  liberacao: LiberacaoResumo | null;
}

/** Quem confirmou a liberação e quando. A observação (texto livre) fica gravada e não volta pela API. */
export interface LiberacaoResumo {
  confirmadaPor: Id;
  confirmadaEm: Date;
}

/**
 * Grava a nota e a trilha `nota_calculada` na transação. A trilha leva só ids, a versão da regra e o
 * total (nada pessoal).
 */
async function gravarNota(
  deps: DependenciasAfiliados,
  tx: Transacao,
  avaliacaoId: Id,
  regra: RegraNota,
  calculo: NotaCalculada,
  ator: AtorAfiliados,
  requestId: string,
): Promise<void> {
  const nota = notaDe(avaliacaoId, regra, calculo, ator.id, deps.relogio.agora());
  await deps.repo.inserirNota(tx, nota);
  await auditar(deps, tx, ator, "nota_calculada", { tipo: "avaliacao", id: avaliacaoId }, requestId, {
    notaId: nota.id,
    regraVersao: String(nota.regraVersao),
    total: String(nota.total),
  });
}

/** Nota de um cálculo: a regra ativa, os dados lidos e o autor. Nada pessoal vai para a nota. */
function notaDe(avaliacaoId: Id, regra: RegraNota, calculo: NotaCalculada, atorId: Id, agora: Date): NotaDaAvaliacao {
  return {
    id: novoId(),
    avaliacaoId,
    regraId: regra.id,
    regraVersao: calculo.versaoRegra,
    total: calculo.total,
    parcelas: calculo.parcelas,
    calculadaEm: agora,
    atorId,
  };
}

const SO_AFILIADO = "A avaliação é só para leads de afiliado.";

/**
 * Avaliação de um lead AFILIADO: abrir (idempotente), marcar critérios e obter. Lead fora do alcance
 * responde `NAO_ENCONTRADO` (pela leitura do `atendimento`); lead de outra jornada nunca ganha
 * avaliação (`AVALIACAO_SO_PARA_AFILIADO`). Escrever exige `afiliados.avaliar`.
 */
export class Avaliacao {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /**
   * Abre a avaliação do lead, se ainda não existe, com a primeira transição do histórico. Com regra
   * ativa, grava também a nota (com auditoria `nota_calculada`, na mesma transação).
   */
  async abrir(ator: AtorAfiliados, leadId: Id, requestId: string): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return conflito("AVALIACAO_SO_PARA_AFILIADO", SO_AFILIADO);

    const existente = await deps.repo.buscarAvaliacaoPorLead(leadId);
    if (existente) return ok(await this.resumo(existente));

    // Dados da nota lidos antes da transação (só leitura): a regra é lida dentro dela.
    const dados = await deps.leitor.lerDadosNota(ator, leadId);
    if (!dados.ok) return dados;

    try {
      const criada = await deps.uow.executar(async (tx) => {
        const agora = deps.relogio.agora();
        const avaliacao: AvaliacaoDoLead = {
          id: novoId(),
          leadId,
          estado: "EM_AVALIACAO",
          criadoEm: agora,
          atualizadoEm: agora,
        };
        await deps.repo.inserirAvaliacao(tx, avaliacao);
        await deps.repo.registrarTransicao(tx, {
          id: novoId(),
          avaliacaoId: avaliacao.id,
          de: null,
          para: "EM_AVALIACAO",
          atorId: ator.id,
          ocorridoEm: agora,
        });
        // Com regra ativa, a nota nasce junto da avaliação; sem regra, fica pendente.
        const regra = await deps.repo.buscarRegraAtiva(tx);
        if (regra) {
          await gravarNota(deps, tx, avaliacao.id, regra, Nota.calcular(dados.valor, regra), ator, requestId);
        }
        return ok(avaliacao);
      });
      if (!criada.ok) return criada;
      return ok(await this.resumo(criada.valor));
    } catch (erro) {
      // Dois pedidos ao mesmo tempo: quem perdeu a corrida lê a avaliação que o outro criou.
      if (erro instanceof ConflitoDeUnicidade) {
        const outra = await deps.repo.buscarAvaliacaoPorLead(leadId);
        if (outra) return ok(await this.resumo(outra));
      }
      throw erro;
    }
  }

  /** Marca (ou remarca) um critério. Só com a avaliação aberta e o critério ligado. */
  async marcar(
    leadId: Id,
    criterioId: Id,
    valor: ValorMarcacao,
    ator: AtorAfiliados,
    observacao?: string | null,
  ): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    if (observacao && observacao.length > LIMITE_OBSERVACAO) {
      return falha("VALIDACAO", `A observação passa de ${LIMITE_OBSERVACAO} caracteres.`);
    }
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return conflito("AVALIACAO_SO_PARA_AFILIADO", SO_AFILIADO);

    return deps.uow.executar(async (tx: Transacao) => {
      // Trava a avaliação até o fim da transação: uma decisão concorrente não fica para trás da marcação.
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (!estadoMarcavel(avaliacao.estado)) {
        return conflito("AVALIACAO_ENCERRADA", "A avaliação já foi encerrada.");
      }
      const criterio = await deps.repo.buscarCriterio(criterioId, tx);
      if (!criterio) return naoEncontrado("Critério não encontrado.");
      if (!criterio.ativo) return conflito("CRITERIO_INATIVO", "O critério está desativado.");

      const existente = (await deps.repo.listarMarcacoes(avaliacao.id, tx)).find((m) => m.criterioId === criterioId);
      await deps.repo.salvarMarcacao(tx, {
        id: existente?.id ?? novoId(),
        avaliacaoId: avaliacao.id,
        criterioId,
        valor,
        observacao: observacao?.trim() ? observacao.trim() : null,
        atorId: ator.id,
        atualizadoEm: deps.relogio.agora(),
      });
      return ok(await this.resumo(avaliacao, tx));
    });
  }

  /** A avaliação do lead, ou `null` se ainda não foi aberta (ou o lead não é AFILIADO). */
  async obter(ator: AtorAfiliados, leadId: Id): Promise<Resultado<AvaliacaoResumo | null>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return ok(null);
    const avaliacao = await deps.repo.buscarAvaliacaoPorLead(leadId);
    if (!avaliacao) return ok(null);
    return ok(await this.resumo(avaliacao));
  }

  /**
   * Calcula uma nota nova com a regra ativa e a grava; as notas anteriores ficam no histórico. Sem
   * regra ativa responde `CONFLITO` com `NOTA_SEM_REGRA_ATIVA` (a ficha mostra a nota como pendente).
   */
  async recalcularNota(ator: AtorAfiliados, leadId: Id, requestId: string): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    const lido = await deps.leitor.lerLead(ator, leadId);
    if (!lido.ok) return lido;
    if (lido.valor.jornada !== "AFILIADO") return conflito("AVALIACAO_SO_PARA_AFILIADO", SO_AFILIADO);
    const dados = await deps.leitor.lerDadosNota(ator, leadId);
    if (!dados.ok) return dados;

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.buscarAvaliacaoPorLead(leadId, tx);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      const regra = await deps.repo.buscarRegraAtiva(tx);
      if (!regra) return conflito("NOTA_SEM_REGRA_ATIVA", "Não há regra de nota ativa.");
      await gravarNota(deps, tx, avaliacao.id, regra, Nota.calcular(dados.valor, regra), ator, requestId);
      return ok(await this.resumo(avaliacao, tx));
    });
  }

  private resumo(avaliacao: AvaliacaoDoLead, tx?: Transacao): Promise<AvaliacaoResumo> {
    return resumirAvaliacao(this.deps.repo, avaliacao, tx);
  }
}

/** A avaliação com o que a ficha precisa: marcações, histórico, notas, entrevistas e decisões. */
export async function resumirAvaliacao(
  repo: RepositorioAfiliados,
  avaliacao: AvaliacaoDoLead,
  tx?: Transacao,
): Promise<AvaliacaoResumo> {
  const criterios = await repo.listarCriterios({ incluirInativos: true }, tx);
  const marcadas = new Map((await repo.listarMarcacoes(avaliacao.id, tx)).map((m) => [m.criterioId, m]));
  const marcacoes: MarcacaoResumo[] = criterios.flatMap((c) => {
    const m = marcadas.get(c.id);
    if (!m) return [];
    return [
      {
        criterioId: c.id,
        criterioNome: c.nome,
        criterioAtivo: c.ativo,
        valor: m.valor,
        observacao: m.observacao,
        atualizadoEm: m.atualizadoEm,
      },
    ];
  });
  return {
    id: avaliacao.id,
    leadId: avaliacao.leadId,
    estado: avaliacao.estado,
    criadoEm: avaliacao.criadoEm,
    atualizadoEm: avaliacao.atualizadoEm,
    marcacoes,
    historico: await repo.listarTransicoes(avaliacao.id, tx),
    notas: (await repo.listarNotas(avaliacao.id, tx)).map((n) => ({
      id: n.id,
      regraVersao: n.regraVersao,
      total: n.total,
      parcelas: n.parcelas,
      calculadaEm: n.calculadaEm,
      atorId: n.atorId,
    })),
    entrevistas: (await repo.listarEntrevistas(avaliacao.id, tx)).map((e) => ({
      id: e.id,
      realizadaEm: e.realizadaEm,
      entrevistadorId: e.entrevistadorId,
      anotacoes: e.anotacoes,
      registradaEm: e.registradaEm,
    })),
    decisoes: (await repo.listarDecisoes(avaliacao.id, tx)).map((d) => ({
      id: d.id,
      tipo: d.tipo,
      motivo: d.motivo,
      contaIds: [...d.contaIds],
      atorId: d.atorId,
      decididaEm: d.decididaEm,
    })),
    liberacao: await resumirLiberacao(repo, avaliacao.id, tx),
  };
}

async function resumirLiberacao(repo: RepositorioAfiliados, avaliacaoId: Id, tx?: Transacao): Promise<LiberacaoResumo | null> {
  const l = await repo.buscarLiberacao(avaliacaoId, tx);
  if (!l) return null;
  return { confirmadaPor: l.confirmadaPor, confirmadaEm: l.confirmadaEm };
}
