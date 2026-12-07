import type {
  Id,
  Outbox,
  Relogio,
  Resultado,
  Transacao,
  UnidadeDeTrabalho,
} from "@mosaico-crm/kernel";
import type { ContaPortal, NivelPortal, TipoContaPortal } from "../dominio/conta-portal.js";
import type { Usuario } from "../dominio/usuario.js";

/** Leituras aceitam `tx` opcional: sem ele, leem fora de transação (ex.: manipuladores do outbox). */
export interface RepositorioUsuarios {
  buscarPorId(id: Id, tx?: Transacao): Promise<Usuario | null>;
  /** Uma consulta só (`IN`) para os ids pedidos; ids que não existem não voltam. */
  buscarPorIds(ids: readonly Id[], tx?: Transacao): Promise<Usuario[]>;
  buscarPorIdExterno(idExterno: string, tx?: Transacao): Promise<Usuario | null>;
  /** O e-mail é normalizado (minúsculas, sem espaços) pelo repositório. */
  buscarPorEmail(email: string, tx?: Transacao): Promise<Usuario | null>;
  contar(tx?: Transacao): Promise<number>;
  contarCeosAtivos(tx?: Transacao): Promise<number>;
  /** Página de usuários, do mais antigo ao mais novo (desempate por id). `total` é a contagem geral. */
  /** Com `tx`, lê na transação de quem chama (sem pegar outra conexão do pool). */
  listar(opcoes: { limite: number; deslocamento: number }, tx?: Transacao): Promise<{ itens: Usuario[]; total: number }>;
  /** Cria ou atualiza (inclusive a carteira de contas). Lança `ConflitoDeUnicidade` se e-mail ou idExterno colidirem com outro usuário. */
  salvar(tx: Transacao, usuario: Usuario): Promise<void>;
  /**
   * Grava a vinculação só se o usuário ainda está CONVIDADO e sem idExterno (UPDATE condicional).
   * Devolve `false` se outra transação mudou o usuário antes: ninguém é reativado por engano.
   */
  vincular(tx: Transacao, usuario: Usuario): Promise<boolean>;
  /** Serializa as decisões que dependem de contagens (último CEO, primeiro CEO) até o fim da transação. */
  travarAdministracao(tx: Transacao): Promise<void>;
}

/** Porta do provedor de identidade (Clerk). Os efeitos só rodam pelos manipuladores do outbox. */
export interface Identidade {
  /**
   * `expiraEm`: fim da validade do token (`exp`), obrigatório (o tempo real fecha nele). Token sem
   * `exp` válido é recusado com `SEM_SESSAO`.
   */
  verificarToken(
    token: string,
  ): Promise<Resultado<{ idExterno: string; emailVerificado: string | null; expiraEm: Date }>>;
  convidar(email: string): Promise<void>;
  revogarSessoes(idExterno: string): Promise<void>;
}

export interface RegistroDeAuditoria {
  id: Id;
  atorId: Id | "sistema";
  acao: string;
  alvoTipo: string;
  alvoId: Id;
  requestId: string;
  ocorridoEm: Date;
  /** Só identificadores não pessoais (ex.: perfilAnterior). Nunca e-mail nem nome. */
  metadados: Record<string, string>;
}

export interface Auditoria {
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

export interface DependenciasAcesso {
  uow: UnidadeDeTrabalho;
  usuarios: RepositorioUsuarios;
  auditoria: Auditoria;
  outbox: Outbox;
  relogio: Relogio;
}

/** Lançada por `RepositorioUsuarios.salvar` quando e-mail ou idExterno já pertencem a outro usuário. */
export class ConflitoDeUnicidade extends Error {
  constructor() {
    super("conflito de unicidade");
    this.name = "ConflitoDeUnicidade";
  }
}

export type SituacaoDaCarteira = "OK" | "INEXISTENTE" | "NAO_PARCEIRA";

/**
 * Confere as contas da carteira de um gestor de parceiro no catálogo: todas existem e todas são
 * de PARCEIRO (a conta INTERNA da Mosaico daria ao gestor os leads de afiliados e de empresas).
 * A composição liga ao `catalogo` (o `acesso` não importa outro módulo). Lê na transação de quem
 * chama. `INEXISTENTE` vale antes de `NAO_PARCEIRA`.
 */
export interface VerificadorDeContas {
  conferirCarteira(ids: readonly Id[], tx: Transacao): Promise<SituacaoDaCarteira>;
}

/** Dependências dos casos de uso que gravam a carteira de contas. */
export type DependenciasAcessoComContas = DependenciasAcesso & { contas: VerificadorDeContas };

/** Tipo e nível de uma conta do catálogo, só o que o portal precisa. `nome` é a razão de exibição, não dado pessoal. */
export interface ContaParaPortal {
  id: Id;
  tipo: TipoContaPortal;
  nome: string;
  nivelPortal: NivelPortal | null;
}

/**
 * Porta para o catálogo. A composição liga ao repositório do `catalogo`, que é o dono da conta e do
 * nível. O `acesso` nunca importa o `catalogo` e nunca guarda o nível: ele é lido a cada chamada.
 */
export interface ContasParaPortal {
  buscar(contaId: Id, tx?: Transacao): Promise<ContaParaPortal | null>;
}

/** Repositório das contas de portal. Leituras aceitam `tx` opcional, como nos demais repositórios. */
export interface RepositorioContasPortal {
  buscarPorId(id: Id, tx?: Transacao): Promise<ContaPortal | null>;
  buscarPorContaId(contaId: Id, tx?: Transacao): Promise<ContaPortal | null>;
  buscarPorIdExterno(idExterno: string, tx?: Transacao): Promise<ContaPortal | null>;
  /** O e-mail é normalizado (minúsculas, sem espaços) pelo repositório. */
  buscarPorEmail(email: string, tx?: Transacao): Promise<ContaPortal | null>;
  listar(tx?: Transacao): Promise<ContaPortal[]>;
  /** Insere ou atualiza. Lança `ConflitoDeUnicidade` se contaId, e-mail ou idExterno colidirem com outra conta. */
  salvar(tx: Transacao, conta: ContaPortal): Promise<void>;
  /**
   * Grava a vinculação só se a conta ainda está CONVIDADA e sem idExterno (UPDATE condicional).
   * Devolve `false` se outra transação vinculou antes.
   */
  vincular(tx: Transacao, conta: ContaPortal): Promise<boolean>;
}

export interface DependenciasContasPortal {
  uow: UnidadeDeTrabalho;
  contasPortal: RepositorioContasPortal;
  contas: ContasParaPortal;
  auditoria: Auditoria;
  outbox: Outbox;
  relogio: Relogio;
}
