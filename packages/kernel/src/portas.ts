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

/** Fila de tarefas em segundo plano. O adaptador real fica para a Fase 1. */
export interface FilaDeTarefas {
  publicar(
    nome: string,
    dados: unknown,
    opcoes?: { atrasoMs?: number; chaveUnica?: string },
  ): Promise<void>;
}
