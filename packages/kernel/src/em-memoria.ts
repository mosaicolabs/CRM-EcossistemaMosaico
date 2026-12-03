import type { EventoDeDominio } from "./evento.js";
import type { Outbox, Transacao, UnidadeDeTrabalho } from "./portas.js";
import type { Resultado } from "./resultado.js";

/** Transação de teste: guarda as ações de desfazer e os eventos ainda não confirmados. */
class TransacaoEmMemoria implements Transacao {
  readonly __marca = "Transacao" as const;
  readonly desfazeres: Array<() => void | Promise<void>> = [];
  readonly eventos: EventoDeDominio[] = [];
}

function comoEmMemoria(tx: Transacao): TransacaoEmMemoria {
  if (!(tx instanceof TransacaoEmMemoria)) {
    throw new Error("Transacao não veio de UnidadeDeTrabalhoEmMemoria");
  }
  return tx;
}

/**
 * Registra como desfazer uma gravação feita na transação. Os repositórios em memória chamam
 * isto logo após gravar; se a unidade de trabalho terminar em falha ou exceção, as ações
 * rodam em ordem inversa (a última gravação é desfeita primeiro).
 */
export function aoDesfazer(tx: Transacao, desfazer: () => void | Promise<void>): void {
  comoEmMemoria(tx).desfazeres.push(desfazer);
}

/** Outbox de teste. Os eventos ficam retidos na transação e só entram em `eventos` no commit. */
export class OutboxEmMemoria implements Outbox {
  private readonly confirmados: EventoDeDominio[] = [];

  /** Eventos confirmados (transações que terminaram em `ok`), em ordem. */
  get eventos(): readonly EventoDeDominio[] {
    return this.confirmados;
  }

  async registrar(tx: Transacao, evento: EventoDeDominio): Promise<void> {
    comoEmMemoria(tx).eventos.push(evento);
  }

  /** Uso interno da UnidadeDeTrabalhoEmMemoria no commit. */
  confirmar(tx: Transacao): void {
    this.confirmados.push(...comoEmMemoria(tx).eventos);
  }
}

/**
 * Unidade de trabalho de teste. `ok: true` confirma: os eventos da transação passam para o
 * outbox. `ok: false` ou exceção descarta os eventos e executa as ações de `aoDesfazer`
 * (a exceção é relançada).
 */
export class UnidadeDeTrabalhoEmMemoria implements UnidadeDeTrabalho {
  constructor(private readonly outbox: OutboxEmMemoria) {}

  async executar<T>(fn: (tx: Transacao) => Promise<Resultado<T>>): Promise<Resultado<T>> {
    const tx = new TransacaoEmMemoria();
    let resultado: Resultado<T>;
    try {
      resultado = await fn(tx);
    } catch (erro) {
      await this.desfazer(tx);
      throw erro;
    }
    if (resultado.ok) {
      this.outbox.confirmar(tx);
    } else {
      await this.desfazer(tx);
    }
    return resultado;
  }

  private async desfazer(tx: TransacaoEmMemoria): Promise<void> {
    for (const desfazer of [...tx.desfazeres].reverse()) await desfazer();
  }
}
