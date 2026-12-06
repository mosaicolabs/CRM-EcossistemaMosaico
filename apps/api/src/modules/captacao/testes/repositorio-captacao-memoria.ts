import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import type { RepositorioCaptacao } from "../casos-de-uso/portas.js";
import type { Atribuicao, Recibo, RegistroIdempotencia } from "../dominio/recibo.js";

/** Captação em memória, desfeita no rollback. `falharEm` simula uma falha de gravação. */
export class RepositorioCaptacaoEmMemoria implements RepositorioCaptacao {
  readonly recibos: Recibo[] = [];
  readonly atribuicoes: Array<{ reciboId: Id; leadId: Id } & Atribuicao> = [];
  readonly idempotencias = new Map<Id, RegistroIdempotencia>();
  falharEm: "salvarRecibo" | "salvarAtribuicao" | "salvarIdempotencia" | null = null;

  private empilhar<T>(tx: Transacao, lista: T[], item: T): void {
    lista.push(item);
    aoDesfazer(tx, () => {
      const i = lista.lastIndexOf(item);
      if (i >= 0) lista.splice(i, 1);
    });
  }

  private talvezFalhar(op: NonNullable<RepositorioCaptacaoEmMemoria["falharEm"]>): void {
    if (this.falharEm === op) throw new Error(`falha simulada em ${op}`);
  }

  async travarIdempotencia(): Promise<void> {
    // Em memória, sem concorrência real.
  }

  async buscarIdempotencia(chave: Id): Promise<RegistroIdempotencia | null> {
    return this.idempotencias.get(chave) ?? null;
  }

  async salvarRecibo(tx: Transacao, recibo: Recibo): Promise<void> {
    this.talvezFalhar("salvarRecibo");
    if (this.recibos.some((r) => r.protocolo === recibo.protocolo)) throw new Error("protocolo repetido");
    this.empilhar(tx, this.recibos, recibo);
  }

  async salvarAtribuicao(tx: Transacao, reciboId: Id, leadId: Id, atribuicao: Atribuicao): Promise<void> {
    this.talvezFalhar("salvarAtribuicao");
    this.empilhar(tx, this.atribuicoes, { reciboId, leadId, ...atribuicao });
  }

  async salvarIdempotencia(tx: Transacao, registro: RegistroIdempotencia): Promise<void> {
    this.talvezFalhar("salvarIdempotencia");
    if (this.idempotencias.has(registro.chave)) throw new Error("idempotência repetida");
    this.idempotencias.set(registro.chave, registro);
    aoDesfazer(tx, () => void this.idempotencias.delete(registro.chave));
  }
}
