import type { Id, Resultado, Transacao } from "@mosaico-crm/kernel";
import type { EntradaDeLeads } from "../../atendimento/index.js";
import type { AtendimentoDaCaptacao } from "../casos-de-uso/portas.js";

/** Entrada do lead pelo `atendimento` (`EntradaDeLeads.registrar`), na transação da captação. */
export class AtendimentoPorModulo implements AtendimentoDaCaptacao {
  constructor(private readonly entradas: Pick<EntradaDeLeads<{ id: Id }>, "registrar">) {}

  async registrarEntrada(
    tx: Transacao,
    entrada: Parameters<AtendimentoDaCaptacao["registrarEntrada"]>[1],
    instante: Date,
    contexto: { requestId: string },
  ): Promise<Resultado<{ leadId: Id; novo: boolean }>> {
    const r = await this.entradas.registrar(tx, entrada, instante, contexto);
    return r.ok ? { ok: true, valor: { leadId: r.valor.leadId, novo: r.valor.novo } } : r;
  }
}
