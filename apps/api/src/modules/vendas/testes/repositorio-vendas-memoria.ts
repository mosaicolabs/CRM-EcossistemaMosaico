import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { Venda } from "../dominio/venda.js";
import { ConflitoDeUnicidadeVenda, type RepositorioVendas } from "../casos-de-uso/portas.js";

/** Repositório de vendas em memória (testes). Garante a mesma unicidade de venda ativa por lead do banco. */
export class RepositorioVendasEmMemoria implements RepositorioVendas {
  private readonly lista: Venda[] = [];

  /** Todas as vendas do lead (registradas e canceladas), em ordem de registro. */
  doLead(leadId: Id): Venda[] {
    return this.lista.filter((v) => v.leadId === leadId).map((v) => ({ ...v, registradaPor: { ...v.registradaPor } }));
  }

  async registrar(_tx: Transacao, venda: Venda): Promise<void> {
    if (venda.estado === "REGISTRADA" && this.lista.some((v) => v.leadId === venda.leadId && v.estado === "REGISTRADA")) {
      throw new ConflitoDeUnicidadeVenda();
    }
    this.lista.push({ ...venda });
  }

  async buscarAtivaDoLead(leadId: Id): Promise<Venda | null> {
    const v = this.lista.find((x) => x.leadId === leadId && x.estado === "REGISTRADA");
    return v ? { ...v } : null;
  }

  async salvar(_tx: Transacao, venda: Venda): Promise<void> {
    const i = this.lista.findIndex((v) => v.id === venda.id);
    if (i < 0) throw new Error("venda inexistente");
    this.lista[i] = { ...venda };
  }
}
