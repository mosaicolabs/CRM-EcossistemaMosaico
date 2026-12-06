import type { EventoDeDominio } from "./evento.js";
import type { Resultado } from "./resultado.js";

/** Transação opaca para o domínio; só os adaptadores sabem o que há dentro. */
export interface Transacao {
  readonly __marca: "Transacao";
}

export interface UnidadeDeTrabalho {
  /** Executa `fn` numa transação. Se `fn` devolver `ok: false` ou lançar, faz rollback. */
  executar<T>(fn: (tx: Transacao) => Promise<Resultado<T>>): Promise<Resultado<T>>;
}

/** Registra eventos na mesma transação da mudança de estado (outbox transacional). */
export interface Outbox {
  registrar(tx: Transacao, evento: EventoDeDominio): Promise<void>;
}

export type ManipuladorDeEvento = (evento: EventoDeDominio) => Promise<void>;

/**
 * Fila de tarefas em segundo plano (adaptador real: pg-boss, executado pelo worker).
 * Os dados viajam como JSON: só ids e valores simples, nunca telefone, e-mail ou nome.
 */
export interface FilaDeTarefas {
  /**
   * Tarefa única. `atrasoMs` adia o início; `chaveUnica` garante no máximo uma tarefa com a mesma
   * chave esperando ou em execução naquela fila (a repetida é descartada em silêncio).
   */
  publicar(
    nome: string,
    dados: Record<string, unknown>,
    opcoes?: { atrasoMs?: number; chaveUnica?: string },
  ): Promise<void>;
  /**
   * Tarefa periódica por expressão cron (5 campos, fuso `America/Sao_Paulo`). Agendar de novo o
   * mesmo nome substitui o agendamento. Com vários workers, cada ocorrência executa uma vez só.
   */
  agendarPeriodica(nome: string, cron: string, dados?: Record<string, unknown>): Promise<void>;
}
