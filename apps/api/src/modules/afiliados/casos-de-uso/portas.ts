import type { Id, Outbox, Relogio, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import type { AvaliacaoDoLead, EstadoAvaliacao, JornadaDoLead, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao } from "../dominio/avaliacao.js";
import type { Criterio } from "../dominio/criterio.js";
import type { DecisaoDaAvaliacao, EntrevistaDaAvaliacao } from "../dominio/decisao.js";
import type { LiberacaoDaAvaliacao } from "../dominio/liberacao.js";
import type { SistemaComercial } from "../dominio/sistema-comercial.js";
import type { DadosAfiliadoParaNota, NotaDaAvaliacao, RegraNota } from "../dominio/nota.js";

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
  /** Campos fechados e sinal "morno" do lead AFILIADO, para a nota. Nunca dado pessoal. */
  lerDadosNota(ator: AtorAfiliados, leadId: Id, tx?: Transacao): Promise<Resultado<DadosAfiliadoParaNota>>;
}

/**
 * Contas de parceiro do direcionamento (D11), respondidas pela leitura pública do `catalogo`. O
 * módulo nunca lê o schema `catalogo`.
 */
export interface ContasDeParceiro {
  /** Das contas pedidas, as que existem e são PARCEIRO (as demais ficam de fora). */
  parceirasAtivas(ids: readonly Id[], tx?: Transacao): Promise<Id[]>;
  /** Todas as contas de PARCEIRO para a tela de aprovação (Tarefa E): id, nome e frente. */
  listarParceiras(): Promise<ContaParceiraDeParceiro[]>;
}

/** Conta de parceiro para o direcionamento: id, nome e a frente (`codigoFrente`). Nada de portal nem contato. */
export interface ContaParceiraDeParceiro {
  id: Id;
  nome: string;
  codigoFrente: string | null;
}

/** Autorização delegada ao `acesso` (capacidade `afiliados.avaliar`). Falha fechada. */
export interface AutorizacaoAfiliados {
  exigirAvaliar(ator: AtorAfiliados): Resultado<void>;
  /** Liberação manual (Tarefa D): só `afiliados.liberar` (CEO). */
  exigirLiberar(ator: AtorAfiliados): Resultado<void>;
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
  /**
   * Lê a avaliação do lead TRAVANDO a linha até o fim da transação (`SELECT … FOR UPDATE`): duas
   * decisões ao mesmo tempo viram uma fila, e a segunda já vê o estado novo.
   */
  travarAvaliacaoPorLead(tx: Transacao, leadId: Id): Promise<AvaliacaoDoLead | null>;
  /** Insere. Lança `ConflitoDeUnicidade` se o lead já tem avaliação. */
  inserirAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void>;
  atualizarAvaliacao(tx: Transacao, avaliacao: AvaliacaoDoLead): Promise<void>;
  registrarTransicao(tx: Transacao, transicao: TransicaoDaAvaliacao): Promise<void>;
  /** Histórico em ordem cronológica (por `ocorridoEm`, depois id). */
  listarTransicoes(avaliacaoId: Id, tx?: Transacao): Promise<TransicaoDaAvaliacao[]>;

  /** A regra ativa, se houver (no máximo uma). */
  buscarRegraAtiva(tx?: Transacao): Promise<RegraNota | null>;
  /** Todas as versões, da mais nova para a mais antiga. */
  listarRegras(tx?: Transacao): Promise<RegraNota[]>;
  /** Lança `ConflitoDeUnicidade` se a versão já existe ou se já há outra regra ativa. */
  inserirRegra(tx: Transacao, regra: RegraNota): Promise<void>;
  /** Marca a regra como inativa (a versão e os pesos ficam). */
  desativarRegra(tx: Transacao, id: Id): Promise<void>;
  /** Serializa a publicação de versões até o fim da transação. */
  travarRegras(tx: Transacao): Promise<void>;
  inserirNota(tx: Transacao, nota: NotaDaAvaliacao): Promise<void>;
  /** Notas da avaliação na ordem de gravação (sequência do banco). A última é a vigente. */
  listarNotas(avaliacaoId: Id, tx?: Transacao): Promise<NotaDaAvaliacao[]>;

  inserirEntrevista(tx: Transacao, entrevista: EntrevistaDaAvaliacao): Promise<void>;
  /** Entrevistas na ordem de registro. */
  listarEntrevistas(avaliacaoId: Id, tx?: Transacao): Promise<EntrevistaDaAvaliacao[]>;
  /** Grava a decisão e o direcionamento (`contaIds`) juntos. */
  inserirDecisao(tx: Transacao, decisao: DecisaoDaAvaliacao): Promise<void>;
  /** Decisões na ordem de gravação (sequência do banco). A última é a atual. */
  listarDecisoes(avaliacaoId: Id, tx?: Transacao): Promise<DecisaoDaAvaliacao[]>;
  /** Lança `ConflitoDeUnicidade` se a avaliação já tem liberação (uma por avaliação). */
  inserirLiberacao(tx: Transacao, liberacao: LiberacaoDaAvaliacao): Promise<void>;
  /** A liberação da avaliação, se houver (no máximo uma). */
  buscarLiberacao(avaliacaoId: Id, tx?: Transacao): Promise<LiberacaoDaAvaliacao | null>;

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
  /** Eventos (`AfiliadoAprovado`) na mesma transação da decisão. */
  outbox: Outbox;
  /** Sistema Comercial (liberação, Tarefa D). Manual: nenhuma chamada externa. */
  sistemaComercial: SistemaComercial;
  contas: ContasDeParceiro;
  relogio: Relogio;
}

/** Estado de uma avaliação com o que a ficha precisa para exibir. */
export type { AvaliacaoDoLead, EstadoAvaliacao, MarcacaoDoCriterio, TransicaoDaAvaliacao, ValorMarcacao };
