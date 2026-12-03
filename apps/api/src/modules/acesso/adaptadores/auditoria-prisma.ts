import type { Prisma } from "@mosaico-crm/database";
import { novoId, type Relogio, type Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../../../infra/banco/unidade-de-trabalho-prisma.js";
import type { Auditoria } from "../casos-de-uso/portas.js";

/** Grava o registro na mesma transação da mudança auditada. */
export class AuditoriaPrisma implements Auditoria {
  constructor(private readonly relogio: Relogio) {}

  async registrar(tx: Transacao, r: Parameters<Auditoria["registrar"]>[1]): Promise<void> {
    await obterTx(tx).registroAuditoria.create({
      data: {
        id: novoId(),
        atorId: r.atorId,
        acao: r.acao,
        alvoTipo: r.alvoTipo,
        alvoId: r.alvoId,
        requestId: r.requestId,
        ocorridoEm: this.relogio.agora(),
        metadados: (r.metadados ?? {}) as Prisma.InputJsonValue,
      },
    });
  }
}
