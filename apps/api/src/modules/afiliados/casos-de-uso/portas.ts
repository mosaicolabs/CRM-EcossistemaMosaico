import type { Id, Relogio, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import type { AvaliacaoDoLead, EstadoAvaliacao, JornadaDoLead, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";

/** Quem age. O módulo só conhece o id; o perfil e a capacidade ficam com o `acesso`. */
export interface AtorAfiliados {
  readonly id: Id;
}

/** O lead, visto pelo módulo: id, jornada e conta. Nenhum dado pessoal. */
export interface LeadParaAvaliacao {
  id: Id;
  jornada: JornadaDoLead;
  contaId: Id;
}

/**
 * Porta de leitura do lead (ligada à API pública do `atendimento` no adaptador). Responde
 * `NAO_ENCONTRADO` quando o lead não existe ou está fora do alcance de quem pergunta.
 */
export interface LeitorDeAfiliado {
  lerLead(ator: AtorAfiliados, leadId: Id, tx?: Transacao): Promise<Resultado<LeadParaAvaliacao>>;
}

/** Autorização delegada ao `acesso` (capacidade `afiliados.avaliar`). Falha fechada. */
export interface AutorizacaoAfiliados {
  exigirAvaliar(ator: AtorAfiliados): Resultado<void>;
}

export interface AuditoriaAfiliados {
  registrar(
    tx: Transacao,
    r: {
      atorId: Id | "sistema";
      acao: string;
      alvoTipo: string;
      alvoId: Id;
      requestId: string;
      metadados?: Record<string, string>;
    },
  ): Promise<void>;
}

/**
 * Repositório do módulo. Leituras aceitam `tx` opcional. `inserirAvaliacao` lança
 * `ConflitoDeUnicidade` quando já existe avaliação para o lead (índice único). Listagens em ordem
 * estável.
 */
export interface RepositorioAfiliados {
  buscarCriterio(id: Id, tx?: Transacao): Promise<Criterio | null>;
  /** Critérios por ordem e depois id. Sem `incluirInativos`, só os ligados. */
  listarCriterios(opcoes: { incluirInativos: boolean }, tx?: Transacao): Promise<Criterio[]>;
  contarCriterios(tx?: Transacao): Promise<number>;
  /** Cria ou atualiza o critério (pelo id). */
  salvarCriterio(tx: Transacao, criterio: Criterio): Promise<void>;
  /** Serializa o seed de critérios até o fim da transação. */
  travarSeed(tx: Transacao): Promise<void>;

  buscarAvaliacaoPorLead(leadId: Id, tx?: Transacao): Promise<AvaliacaoDoLead | null>;
  /** Insere. Lança `ConflitoDeUnicidade` se o lead já tem avaliação. */
  inserirAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void>;
  atualizarAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void>;
  registrarTransicao(tx: Transacao, transicao: TransicaoDaAvaliacao): Promise<void>;
  /** Histórico em ordem cronológica (por `ocorridoEm`, depois id). */
  listarTransicoes(avaliacaoId: Id, tx?: Transacao): Promise<TransicaoDaAvaliacao[]>;

  listarMarcacoes(avaliacaoId: Id, tx?: Transacao): Promise<MarcacaoDoCriterio[]>;
  /** Cria ou atualiza a marcação do par (avaliação, critério). */
  salvarMarcacao(tx: Transacao, marcacao: MarcacaoDoCriterio): Promise<void>;
}

/** A unicidade de um campo (ex.: `leadId`) foi violada. Só nomes de campo, nunca valores. */
export class ConflitoDeUnicidade extends Error {
  readonly campos: readonly string[];
  constructor(campos: readonly string[] = []) {
    super("conflito de unicidade");
    this.name = "ConflitoDeUnicidade";
    this.campos = campos;
  }
}

export interface DependenciasAfiliados {
  uow: UnidadeDeTrabalho;
  repo: RepositorioAfiliados;
  auditoria: AuditoriaAfiliados;
  autorizacao: AutorizacaoAfiliados;
  leitor: LeitorDeAfiliado;
  relogio: Relogio;
}

/** Estado de uma avaliação com o que a ficha precisa para exibir. */
export type { AvaliacaoDoLead, EstadoAvaliacao, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao };
