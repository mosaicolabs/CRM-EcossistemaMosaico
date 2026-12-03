import { Prisma } from "@mosaico-crm/database";
import type { EventoDeDominio, Outbox, Transacao } from "@mosaico-crm/kernel";
import { obterTx } from "../banco/unidade-de-trabalho-prisma.js";

/** Grava o evento na mesma transação da mudança de estado. */
export class OutboxPrisma implements Outbox {
  async registrar(tx: Transacao, evento: EventoDeDominio): Promise<void> {
    await obterTx(tx).outboxEvento.create({
      data: {
        id: evento.id,
        tipo: evento.tipo,
        versao: evento.versao,
        dados: (evento.dados ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        ocorridoEm: evento.ocorridoEm,
        proximaTentativaEm: evento.ocorridoEm,
      },
    });
  }
}
