import type { LeadPortalDetalhe, LeadPortalItem } from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import type { LeadEntregueLido, LeadsDoParceiro } from "../../atendimento/index.js";
import type { LeadsDaConta, PedidoLeadsDaConta } from "../casos-de-uso/portas.js";

const itemDe = (l: LeadEntregueLido): LeadPortalItem => ({
  id: l.id,
  nome: l.nome,
  telefone: l.telefone,
  email: l.email,
  etapa: { id: l.etapaId, nome: l.etapaNome, categoria: l.categoria },
  campanha: l.campanhaNome,
  nicho: l.nichoNome,
  entregueEm: l.entregueEm.toISOString(),
});

/**
 * Leads entregues de um parceiro, pela API pública do `atendimento` (`LeadsDoParceiro`). Converte
 * para o contrato do portal: o dado pessoal sai aqui, e só para quem o nível libera (a rota decide).
 */
export class LeadsDaContaPorAtendimento implements LeadsDaConta {
  constructor(private readonly atendimento: Pick<LeadsDoParceiro, "listarEntregues" | "detalheEntregue">) {}

  async listarEntregues(contaId: Id, pedido: PedidoLeadsDaConta): Promise<{ itens: LeadPortalItem[]; total: number }> {
    const { itens, total } = await this.atendimento.listarEntregues(contaId, {
      periodo: { inicio: pedido.inicio, fim: pedido.fim },
      ...(pedido.campanhaId ? { campanhaId: pedido.campanhaId } : {}),
      ...(pedido.nichoId ? { nichoId: pedido.nichoId } : {}),
      limite: pedido.limite,
      deslocamento: pedido.deslocamento,
    });
    return { itens: itens.map(itemDe), total };
  }

  async detalheEntregue(contaId: Id, leadId: Id): Promise<LeadPortalDetalhe | null> {
    const lead = await this.atendimento.detalheEntregue(contaId, leadId);
    if (!lead) return null;
    const etapas = lead.etapas.map((e) => ({ id: e.id, nome: e.nome, categoria: e.categoria }));
    return { ...itemDe(lead), respostas: lead.respostas, etapas };
  }
}
