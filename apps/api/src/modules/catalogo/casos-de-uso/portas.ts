import type { Id, Relogio, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import type { Campanha, Nicho } from "../dominio/campanha-nicho.js";
import type { ChaveFormulario } from "../dominio/chave.js";
import type { Conta } from "../dominio/conta.js";
import type { Landing } from "../dominio/landing.js";
import type { Oferta } from "../dominio/oferta.js";
import type { EstadoChave, Jornada, TipoConta } from "../dominio/tipos.js";

export interface Paginacao {
  limite: number;
  deslocamento: number;
}

export interface Pagina<T> {
  itens: T[];
  total: number;
}

/**
 * Repositório do catálogo. Leituras aceitam `tx` opcional. Listagens em ordem estável
 * (criação, depois id). `salvar*` cria ou atualiza e lança `ConflitoDeUnicidade` quando um nome,
 * rótulo, subdomínio ou valor de chave já existe. `remover*` lança `ConflitoDeDependencia` quando
 * outro item do catálogo ainda aponta para o removido.
 */
export interface RepositorioCatalogo {
  buscarConta(id: Id, tx?: Transacao): Promise<Conta | null>;
  /** Uma consulta só (`IN`); ids que não existem simplesmente não voltam. */
  buscarContasPorIds(ids: readonly Id[], tx?: Transacao): Promise<Conta[]>;
  buscarContaPorNome(nome: string, tx?: Transacao): Promise<Conta | null>;
  /** A frente já está ligada a outra conta? (a unicidade também é garantida no banco) */
  buscarContaPorCodigoFrente(codigo: string, tx?: Transacao): Promise<Conta | null>;
  listarContas(opcoes: Paginacao & { tipo?: TipoConta }, tx?: Transacao): Promise<Pagina<Conta>>;
  salvarConta(tx: Transacao, conta: Conta): Promise<void>;
  removerConta(tx: Transacao, id: Id): Promise<void>;

  buscarOferta(id: Id, tx?: Transacao): Promise<Oferta | null>;
  /** Uma consulta só (`IN`) para as ofertas pedidas; ids que não existem não voltam. */
  buscarOfertasPorIds(ids: readonly Id[], tx?: Transacao): Promise<Oferta[]>;
  buscarOfertaPorNome(contaId: Id, nome: string, tx?: Transacao): Promise<Oferta | null>;
  listarOfertas(opcoes: Paginacao & { contaId?: Id }, tx?: Transacao): Promise<Pagina<Oferta>>;
  salvarOferta(tx: Transacao, oferta: Oferta): Promise<void>;
  removerOferta(tx: Transacao, id: Id): Promise<void>;

  buscarCampanha(id: Id, tx?: Transacao): Promise<Campanha | null>;
  listarCampanhas(opcoes: Paginacao & { ofertaId?: Id }, tx?: Transacao): Promise<Pagina<Campanha>>;
  salvarCampanha(tx: Transacao, campanha: Campanha): Promise<void>;
  removerCampanha(tx: Transacao, id: Id): Promise<void>;

  buscarNicho(id: Id, tx?: Transacao): Promise<Nicho | null>;
  listarNichos(opcoes: Paginacao & { campanhaId?: Id }, tx?: Transacao): Promise<Pagina<Nicho>>;
  salvarNicho(tx: Transacao, nicho: Nicho): Promise<void>;
  removerNicho(tx: Transacao, id: Id): Promise<void>;

  buscarLanding(id: Id, tx?: Transacao): Promise<Landing | null>;
  listarLandings(opcoes: Paginacao & { contaId?: Id }, tx?: Transacao): Promise<Pagina<Landing>>;
  salvarLanding(tx: Transacao, landing: Landing): Promise<void>;
  removerLanding(tx: Transacao, id: Id): Promise<void>;

  buscarChave(id: Id, tx?: Transacao): Promise<ChaveFormulario | null>;
  buscarChavePorValor(valor: string, tx?: Transacao): Promise<ChaveFormulario | null>;
  listarChaves(
    opcoes: Paginacao & { ofertaId?: Id; estado?: EstadoChave },
    tx?: Transacao,
  ): Promise<Pagina<ChaveFormulario>>;
  salvarChave(tx: Transacao, chave: ChaveFormulario): Promise<void>;
  removerChave(tx: Transacao, id: Id): Promise<void>;
  /**
   * Jornada e conta de cada chave ATIVA que aponta para a fila (um item por chave). Usado pelo
   * `atendimento` para não deixar a fila parar de atender a conta de uma chave ativa.
   */
  chavesAtivasDaFila(filaId: Id, tx?: Transacao): Promise<Array<{ jornada: Jornada; contaId: Id }>>;

  /** Serializa o seed (duas execuções simultâneas não duplicam nada) até o fim da transação. */
  travarSeed(tx: Transacao): Promise<void>;
  /** A versão do seed já foi aplicada neste banco? */
  seedAplicado(versao: number, tx: Transacao): Promise<boolean>;
  /** Marca a versão do seed como aplicada (na mesma transação do seed). */
  registrarSeed(tx: Transacao, versao: number, aplicadoEm: Date): Promise<void>;
}

/**
 * Porta para o módulo `atendimento`: a fila pode receber os leads desta chave? Ela precisa estar
 * operando (ATIVA, com horário e prazo), atender a jornada e a conta da chave (`destino`) e ter ao
 * menos um responsável ativo. Na dúvida, a resposta é `false` (falha fechada).
 */
export interface VerificadorDeFila {
  temResponsavelAtivo(
    filaId: Id,
    destino: { jornada: Jornada; contaId: Id },
    tx?: Transacao,
  ): Promise<boolean>;
}

/** Quem age no catálogo. O catálogo só conhece o id; o resto fica com o módulo `acesso`. */
export interface AtorCatalogo {
  readonly id: Id;
}

/** Autorização delegada ao módulo `acesso` (capacidade `catalogo.configurar`, só do CEO). */
export interface AutorizacaoCatalogo {
  exigirConfigurar(ator: AtorCatalogo): Resultado<void>;
}

export interface AuditoriaCatalogo {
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

export interface DependenciasCatalogo {
  uow: UnidadeDeTrabalho;
  repo: RepositorioCatalogo;
  auditoria: AuditoriaCatalogo;
  autorizacao: AutorizacaoCatalogo;
  verificadorDeFila: VerificadorDeFila;
  relogio: Relogio;
  /** Gera o valor opaco de uma chave nova. Padrão: `gerarValorChave` do domínio. */
  gerarValorChave?: () => string;
}

export class ConflitoDeUnicidade extends Error {
  /** Campos da restrição violada, quando o banco informa (ex.: `["codigoFrente"]`). Só nomes, nunca valores. */
  readonly campos: readonly string[];
  constructor(campos: readonly string[] = []) {
    super("conflito de unicidade");
    this.name = "ConflitoDeUnicidade";
    this.campos = campos;
  }
}

export class ConflitoDeDependencia extends Error {
  constructor() {
    super("conflito de dependência");
    this.name = "ConflitoDeDependencia";
  }
}
