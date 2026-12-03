import { novoId, type Relogio, type Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import type { Auditoria, RegistroDeAuditoria } from "../casos-de-uso/portas.js";

export class AuditoriaEmMemoria implements Auditoria {
  private readonly lista: RegistroDeAuditoria[] = [];

  constructor(private readonly relogio: Relogio) {}

  get registros(): readonly RegistroDeAuditoria[] {
    return this.lista;
  }

  async registrar(tx: Transacao, r: Parameters<Auditoria["registrar"]>[1]): Promise<void> {
    const registro: RegistroDeAuditoria = {
      id: novoId(),
      atorId: r.atorId,
      acao: r.acao,
      alvoTipo: r.alvoTipo,
      alvoId: r.alvoId,
      requestId: r.requestId,
      ocorridoEm: this.relogio.agora(),
      metadados: { ...r.metadados },
    };
    this.lista.push(registro);
    aoDesfazer(tx, () => {
      const i = this.lista.indexOf(registro);
      if (i >= 0) this.lista.splice(i, 1);
    });
  }
}
