import type { Id, Relogio, Transacao } from "@mosaico-crm/kernel";
import { cancelarVenda } from "../dominio/venda.js";
import type { AuditoriaVendas, RepositorioVendas } from "./portas.js";

export interface DependenciasCancelamento {
  repo: RepositorioVendas;
  auditoria: AuditoriaVendas;
  relogio: Relogio;
}

/**
 * Cancela a venda REGISTRADA do lead, na transação de quem chama (o atendimento, ao sair de GANHO).
 * Sem venda ativa, não faz nada. O motivo vai para a venda; a auditoria guarda só ids.
 */
export class CancelarVendaDoLead {
  constructor(private readonly deps: DependenciasCancelamento) {}

  async executar(
    tx: Transacao,
    dados: { leadId: Id; motivo: string; atorId: Id | "sistema"; requestId: string },
  ): Promise<void> {
    const ativa = await this.deps.repo.buscarAtivaDoLead(dados.leadId, tx);
    if (!ativa) return;
    await this.deps.repo.salvar(tx, cancelarVenda(ativa, dados.motivo, this.deps.relogio));
    await this.deps.auditoria.registrar(tx, {
      atorId: dados.atorId,
      acao: "vendas.venda_cancelada",
      alvoTipo: "venda",
      alvoId: ativa.id,
      requestId: dados.requestId,
    });
  }
}
