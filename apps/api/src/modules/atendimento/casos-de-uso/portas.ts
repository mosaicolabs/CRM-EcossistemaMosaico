import type { Id, Outbox, Relogio, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import type { Atendente } from "../dominio/atendente.js";
import type { NivelPortal } from "../dominio/entrega.js";
import type { Fila } from "../dominio/fila.js";
import type { Fuso } from "../dominio/horario.js";
import type { Jornada } from "../dominio/tipos.js";
import type { RepositorioDistribuicao } from "./portas-distribuicao.js";
import type { RepositorioEntradas } from "./portas-entradas.js";
import type { EscopoDeLeads } from "../dominio/visibilidade.js";
import type { RepositorioFunis } from "./portas-funis.js";
import type { RepositorioTrabalho } from "./portas-trabalho.js";

export interface Paginacao {
  limite: number;
  deslocamento: number;
}

export interface Pagina<T> {
  itens: T[];
  total: number;
}

export interface MembroDaCarteira {
  usuarioId: Id;
  /** Quando entrou na carteira. A ordem da carteira (entrada, depois id) é a ordem do rodízio. */
  desde: Date;
}

/**
 * Repositório do atendimento (filas, carteiras e configuração dos atendentes). Leituras aceitam
 * `tx` opcional. `salvarFila` cria ou atualiza (inclusive as contas) e lança `ConflitoDeUnicidade`
 * quando o nome já existe ou quando já há outra fila reserva.
 */
export interface RepositorioAtendimento {
  buscarFila(id: Id, tx?: Transacao): Promise<Fila | null>;
  buscarFilaReserva(tx?: Transacao): Promise<Fila | null>;
  listarFilas(opcoes: Paginacao, tx?: Transacao): Promise<Pagina<Fila>>;
  salvarFila(tx: Transacao, fila: Fila): Promise<void>;
  /** Trava a linha da fila até o fim da transação (decisões sobre a carteira não se cruzam). */
  travarFila(tx: Transacao, id: Id): Promise<void>;

  /** Membros da carteira, em ordem de entrada (desempate pelo id). */
  listarMembros(filaId: Id, tx?: Transacao): Promise<MembroDaCarteira[]>;
  /** Lança `ConflitoDeUnicidade` se o usuário já está na carteira. */
  adicionarMembro(tx: Transacao, filaId: Id, usuarioId: Id, desde: Date): Promise<void>;
  /** Devolve `false` se o usuário não estava na carteira. */
  removerMembro(tx: Transacao, filaId: Id, usuarioId: Id): Promise<boolean>;
  /** Filas em cuja carteira o usuário está (visibilidade do atendente, T1.6). */
  filasDoMembro(usuarioId: Id, tx?: Transacao): Promise<Id[]>;

  buscarAtendente(usuarioId: Id, tx?: Transacao): Promise<Atendente | null>;
  salvarAtendente(tx: Transacao, atendente: Atendente): Promise<void>;

  /** Serializa o seed (execuções simultâneas não duplicam a reserva) até o fim da transação. */
  travarSeed(tx: Transacao): Promise<void>;
  seedAplicado(versao: number, tx: Transacao): Promise<boolean>;
  registrarSeed(tx: Transacao, versao: number, aplicadoEm: Date): Promise<void>;
}

/**
 * Usuários internos, do módulo `acesso` (pela interface pública dele, no adaptador). O atendimento
 * só precisa do id; as regras de perfil, estado e escopo de contas ficam no `acesso`.
 */
export interface DiretorioDeUsuarios<U extends { id: Id }> {
  buscar(id: Id, tx?: Transacao): Promise<U | null>;
  /** Vários usuários numa consulta só (ids que não existem não voltam). */
  buscarVarios(ids: readonly Id[], tx?: Transacao): Promise<U[]>;
  /**
   * O usuário pode atender leads destas contas? (ATIVO, perfil que trabalha leads e, para o gestor
   * de parceiro, todas as contas na carteira dele.) Lista vazia = sem escopo de conta (reserva).
   */
  podeAtender(usuario: U, contas: readonly Id[]): boolean;
  /** CEO ATIVO (dono da fila reserva). */
  ehCeoAtivo(usuario: U): boolean;
  /**
   * O CEO ATIVO mais antigo (seed da reserva; dono da reserva na distribuição). Com `tx`, lê na
   * transação de quem chama: nunca pegar outra conexão do pool enquanto a transação segura travas.
   */
  primeiroCeoAtivo(tx?: Transacao): Promise<U | null>;
  /**
   * Ids dos gestores a alertar sobre um lead (reserva, prazo estourado): todo CEO ATIVO, o
   * GESTOR_AFILIADOS ATIVO nos leads AFILIADO e o GESTOR_PARCEIRO ATIVO com a conta na carteira.
   */
  gestoresDoLead(jornada: Jornada, contaId: Id, tx?: Transacao): Promise<Id[]>;
}

/** Contas do catálogo (pela interface pública do `catalogo`, no adaptador). */
export interface ContasDoCatalogo {
  existe(contaId: Id, tx?: Transacao): Promise<boolean>;
  /** Nível do portal da conta agora (`null` se a conta não tem nível). Decide quem move a etapa (D10). */
  nivelPortal(contaId: Id, tx?: Transacao): Promise<NivelPortal | null>;
}

/**
 * Vendas, vistas pelo atendimento (plano 006, Tarefa C). O módulo `vendas` não é importado aqui: a
 * composição liga a implementação. Ao sair de GANHO, a venda ativa do lead é cancelada na MESMA
 * transação (correção do gestor, ou qualquer movimento que tire o lead de ganho).
 */
export interface VendasDoLead {
  cancelarDoLead(tx: Transacao, leadId: Id, motivo: string, atorId: Id | "sistema", requestId: string): Promise<void>;
}

/** Id e nome de um item do catálogo (rótulo para filtros e colunas da fila). */
export interface RotuloDoCatalogo {
  id: Id;
  nome: string;
}

/**
 * Nomes de contas, campanhas e nichos do catálogo (pela interface pública do `catalogo`, no
 * adaptador). `null` pede todos (só para quem vê tudo); com ids, devolve só os que existem.
 */
export interface NomesDoCatalogo {
  nomes(pedido: {
    contas: readonly Id[] | null;
    campanhas: readonly Id[] | null;
    nichos: readonly Id[] | null;
    /** Ofertas pedidas por id (ausente = nenhuma). Só a busca de contatos pede. */
    ofertas?: readonly Id[];
  }): Promise<{
    contas: RotuloDoCatalogo[];
    campanhas: RotuloDoCatalogo[];
    nichos: RotuloDoCatalogo[];
    ofertas: RotuloDoCatalogo[];
  }>;
}

/** Jornada e conta de uma chave de formulário ATIVA que aponta para a fila. */
export interface DestinoDeChaveAtiva {
  jornada: string;
  contaId: Id;
}

/**
 * Chaves de formulário do catálogo (pela interface pública do `catalogo`, no adaptador). O
 * atendimento não lê tabelas do catálogo: pergunta por aqui.
 */
export interface ChavesDoCatalogo {
  /** Um item por chave ATIVA que aponta para a fila. */
  ativasDaFila(filaId: Id, tx?: Transacao): Promise<DestinoDeChaveAtiva[]>;
}

/** Campanhas do catálogo (pela interface pública do `catalogo`, no adaptador). */
export interface CampanhasDoCatalogo {
  /** A conta dona da campanha, ou `null` se a campanha não existe. */
  contaDaCampanha(campanhaId: Id, tx?: Transacao): Promise<Id | null>;
}

/** Quem age. O atendimento só conhece o id; o resto fica com o `acesso`. */
export interface AtorAtendimento {
  readonly id: Id;
}

/** Autorização delegada ao `acesso`. */
export interface AutorizacaoAtendimento {
  /** Configurar filas, carteiras, horários e prazos (capacidade `filas.configurar`, só o CEO). */
  exigirConfigurar(ator: AtorAtendimento): Resultado<void>;
  /** Mexer na própria disponibilidade (usuário ATIVO com perfil que trabalha leads). */
  exigirAtender(ator: AtorAtendimento): Resultado<void>;
  /** Configurar funis e etapas (capacidade `funis.configurar`, só o CEO). */
  exigirConfigurarFunis(ator: AtorAtendimento): Resultado<void>;
  /** CEO ATIVO (vê e move qualquer lead). */
  ehCeoAtivo(ator: AtorAtendimento): boolean;
  /** Vê nomes de usuários nas listas (capacidade `usuarios.gerenciar`: só o CEO ATIVO). Quem não vê recebe "Você" ou "Outra pessoa". */
  podeVerNomesDeUsuarios(ator: AtorAtendimento): boolean;
  /** Usuário ATIVO que trabalha leads desta conta (o gestor de parceiro só nas contas dele). */
  podeTrabalharLeadsDaConta(ator: AtorAtendimento, contaId: Id): boolean;
  /**
   * Gestor que pode redistribuir o lead: CEO ATIVO; GESTOR_AFILIADOS ATIVO em lead AFILIADO;
   * GESTOR_PARCEIRO ATIVO só em lead de conta da carteira dele.
   */
  podeRedistribuir(ator: AtorAtendimento, lead: { jornada: Jornada; contaId: Id }): boolean;
  /**
   * Escopo de leads do perfil (T1.6): CEO tudo; gestor de afiliados a jornada AFILIADO; gestor de
   * parceiro as contas da carteira (sem conta: NENHUM); atendente as filas da carteira dele.
   */
  escopoDeLeads(ator: AtorAtendimento): EscopoDeLeads;
}

export interface AuditoriaAtendimento {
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

export interface DependenciasAtendimento<U extends { id: Id } = { id: Id }> {
  uow: UnidadeDeTrabalho;
  repo: RepositorioAtendimento;
  auditoria: AuditoriaAtendimento;
  autorizacao: AutorizacaoAtendimento;
  usuarios: DiretorioDeUsuarios<U>;
  contas: ContasDoCatalogo;
  chaves: ChavesDoCatalogo;
  campanhas: CampanhasDoCatalogo;
  funis: RepositorioFunis;
  distribuicao: RepositorioDistribuicao;
  /** Entradas pela captação (contato, dados da jornada, histórico, aviso de mesmo contato). */
  entradas: RepositorioEntradas;
  /**
   * Vendas do módulo `vendas` (obrigatória: ligada na composição e nos mundos de teste). Sem ela, um
   * lead que sai de GANHO deixaria a venda ativa para trás (plano 006, revisão final, item 1).
   */
  vendas: VendasDoLead;
  /** Trabalho no lead (T1.6): movimentos, notas, fila de leads e tarefas do dia. */
  trabalho: RepositorioTrabalho;
  outbox: Outbox;
  fuso: Fuso;
  relogio: Relogio;
}

export class ConflitoDeUnicidade extends Error {
  constructor() {
    super("conflito de unicidade");
    this.name = "ConflitoDeUnicidade";
  }
}
