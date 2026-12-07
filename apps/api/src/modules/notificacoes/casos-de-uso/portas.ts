import type { Id, Relogio } from "@mosaico-crm/kernel";
import type { Aviso } from "../dominio/aviso.js";
import type { MensagemTempoReal } from "../dominio/tempo-real.js";

export interface PaginaDeAvisos {
  itens: Aviso[];
  total: number;
  naoLidos: number;
}

/** Avisos do schema `notificacoes`. */
export interface RepositorioAvisos {
  /** Grava os avisos, ignorando os que já existem para o mesmo (evento, usuário). */
  gravar(avisos: readonly Aviso[]): Promise<void>;
  /** Os avisos já gravados deste evento para estes usuários (inclusive de uma entrega anterior). */
  doEvento(eventoId: Id, usuarioIds: readonly Id[]): Promise<Aviso[]>;
  listar(usuarioId: Id, opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean }): Promise<PaginaDeAvisos>;
  /** Marca como lido SÓ se o aviso é do usuário; devolve o aviso, ou `null` se não é dele ou não existe. */
  marcarLido(usuarioId: Id, avisoId: Id, instante: Date): Promise<Aviso | null>;
}

/** Visibilidade dos leads, decidida pelo `atendimento` (mesma regra da fila e da ficha). */
export interface AlcanceDosLeads {
  situacao(leadId: Id): Promise<{ estado: "ABERTO" | "GANHO" | "PERDIDO"; responsavelId: Id | null } | null>;
  /** Dos usuários informados, os que enxergam o lead agora (ativos, no escopo). */
  quemEnxerga(leadId: Id, usuarioIds: readonly Id[]): Promise<Id[]>;
  /**
   * Gestores ATIVOS do lead, pela regra do `atendimento`: o CEO e o gestor da jornada (no lead
   * AFILIADO, os gestores de afiliados) ou da conta. Lead inexistente: lista vazia.
   */
  gestoresDoLead(leadId: Id): Promise<Id[]>;
}

/**
 * `TempoReal.publicar(usuarioId, {tipo, id})`: avisa as conexões do usuário que há novidade. No
 * worker, é o `NOTIFY` do PostgreSQL; na API, a entrega aos WebSockets. Só ids e o tipo.
 */
export interface TempoReal {
  publicar(usuarioId: Id, mensagem: MensagemTempoReal): Promise<void>;
}

/** Log das falhas que não interrompem nada (compatível com o `warn(obj, msg)` do pino). Só ids e códigos. */
export interface RegistroNotificacoes {
  warn(dados: { usuarioId: Id; tipo: string; codigo: string }, mensagem: string): void;
}

export interface DependenciasNotificacoes {
  avisos: RepositorioAvisos;
  alcance: AlcanceDosLeads;
  tempoReal: TempoReal;
  relogio: Relogio;
  registro?: RegistroNotificacoes;
}

/** Código seguro para log: o `code` do erro (PostgreSQL, Node) ou o nome. Nunca a mensagem. */
export function codigoDoErro(erro: unknown): string {
  const codigo = (erro as { code?: unknown } | null)?.code;
  if (typeof codigo === "string" && /^[A-Za-z0-9_]{1,20}$/.test(codigo)) return codigo;
  return erro instanceof Error ? erro.name : "desconhecido";
}
