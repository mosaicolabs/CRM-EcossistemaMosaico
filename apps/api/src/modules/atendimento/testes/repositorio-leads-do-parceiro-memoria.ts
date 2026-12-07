import type { Id } from "@mosaico-crm/kernel";
import type { EtapaDoFunilLida, LinhaLeadEntregue, RepositorioLeadsDoParceiro } from "../casos-de-uso/leads-do-parceiro.js";

/** Lead de teste: a conta e a jornada ficam aqui (a linha pública não as carrega). */
export interface LeadDeTesteParceiro extends LinhaLeadEntregue {
  contaId: Id;
  jornada: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO";
}

/**
 * Repositório em memória da leitura do parceiro. Mesmo critério do Prisma: só leads da conta, da
 * jornada COMPRADOR_PARCEIRO e já entregues, dentro do período e da campanha/nicho pedidos.
 */
export class RepositorioLeadsDoParceiroEmMemoria implements RepositorioLeadsDoParceiro {
  readonly leads: LeadDeTesteParceiro[] = [];
  private readonly etapasPorFunil = new Map<Id, EtapaDoFunilLida[]>();

  /** Define as etapas de um funil de teste (na ordem em que devem sair). */
  definirEtapas(funilId: Id, etapas: EtapaDoFunilLida[]): void {
    this.etapasPorFunil.set(funilId, etapas);
  }

  async etapasDoFunil(funilId: Id): Promise<EtapaDoFunilLida[]> {
    return (this.etapasPorFunil.get(funilId) ?? []).map((e) => ({ ...e }));
  }

  /** Grava um lead de teste. Entrega é um campo direto (a Tarefa C faz a entrega de verdade). */
  adicionar(lead: LeadDeTesteParceiro): void {
    this.leads.push(lead);
  }

  async listarEntregues(
    contaId: Id,
    filtro: { inicio: Date; fimExclusivo: Date; campanhaId?: Id; nichoId?: Id; limite: number; deslocamento: number },
  ): Promise<{ itens: LinhaLeadEntregue[]; total: number }> {
    const filtrados = this.leads
      .filter((l) => this.elegivel(l, contaId))
      .filter((l) => l.entregueEm >= filtro.inicio && l.entregueEm < filtro.fimExclusivo)
      .filter((l) => (filtro.campanhaId ? l.campanhaId === filtro.campanhaId : true))
      .filter((l) => (filtro.nichoId ? l.nichoId === filtro.nichoId : true))
      .sort((a, b) => b.entregueEm.getTime() - a.entregueEm.getTime() || (a.id < b.id ? 1 : -1));
    return {
      itens: filtrados.slice(filtro.deslocamento, filtro.deslocamento + filtro.limite).map(semConta),
      total: filtrados.length,
    };
  }

  async detalheEntregue(contaId: Id, leadId: Id): Promise<LinhaLeadEntregue | null> {
    const lead = this.leads.find((l) => l.id === leadId && this.elegivel(l, contaId));
    return lead ? semConta(lead) : null;
  }

  private elegivel(l: LeadDeTesteParceiro, contaId: Id): boolean {
    return l.contaId === contaId && l.jornada === "COMPRADOR_PARCEIRO" && l.entregueEm !== null;
  }
}

/** A linha pública não carrega conta nem jornada: copia só os campos da linha. */
function semConta(l: LeadDeTesteParceiro): LinhaLeadEntregue {
  return {
    id: l.id,
    nome: l.nome,
    telefone: l.telefone,
    email: l.email,
    respostas: l.respostas,
    etapaId: l.etapaId,
    etapaNome: l.etapaNome,
    categoria: l.categoria,
    funilId: l.funilId,
    entregueEm: l.entregueEm,
    campanhaId: l.campanhaId,
    nichoId: l.nichoId,
  };
}
