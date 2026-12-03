import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import type { RepositorioEntradas } from "../casos-de-uso/portas-entradas.js";
import type { ContatoDoLead, DetalhesDoLead, ItemHistorico } from "../dominio/entrada.js";
import type { Jornada } from "../dominio/tipos.js";

interface ContatoGravado extends ContatoDoLead {
  leadId: Id;
  jornada: Jornada;
  contaId: Id;
}

/** Entradas em memória (contato, dados da jornada, histórico, aviso), desfeitas no rollback. */
export class RepositorioEntradasEmMemoria implements RepositorioEntradas {
  readonly contatos: ContatoGravado[] = [];
  readonly detalhes = new Map<Id, DetalhesDoLead>();
  readonly historico: ItemHistorico[] = [];
  readonly vinculos: Array<{ leadId: Id; outroLeadId: Id }> = [];

  private empilhar<T>(tx: Transacao, lista: T[], item: T): void {
    lista.push(item);
    aoDesfazer(tx, () => {
      const i = lista.lastIndexOf(item);
      if (i >= 0) lista.splice(i, 1);
    });
  }

  private bate(c: ContatoDoLead, outro: ContatoDoLead): boolean {
    return (c.telefone !== null && c.telefone === outro.telefone) || (c.email !== null && c.email === outro.email);
  }

  async travarContato(): Promise<void> {
    // Em memória, sem concorrência real.
  }

  async leadDoContato(_tx: Transacao, jornada: Jornada, contaId: Id, contato: ContatoDoLead): Promise<Id | null> {
    return this.contatos.find((c) => c.jornada === jornada && c.contaId === contaId && this.bate(c, contato))?.leadId ?? null;
  }

  async outrosLeadsDoContato(_tx: Transacao, contato: ContatoDoLead, excetoLeadId: Id): Promise<Id[]> {
    return this.contatos.filter((c) => c.leadId !== excetoLeadId && this.bate(c, contato)).map((c) => c.leadId);
  }

  async salvarEntrada(
    tx: Transacao,
    lead: { id: Id; jornada: Jornada; contaId: Id },
    contato: ContatoDoLead,
    detalhes: DetalhesDoLead,
  ): Promise<void> {
    this.empilhar(tx, this.contatos, { leadId: lead.id, jornada: lead.jornada, contaId: lead.contaId, ...contato });
    this.detalhes.set(lead.id, detalhes);
    aoDesfazer(tx, () => void this.detalhes.delete(lead.id));
  }

  async vincularMesmoContato(tx: Transacao, leadId: Id, outroLeadId: Id): Promise<void> {
    for (const [a, b] of [
      [leadId, outroLeadId],
      [outroLeadId, leadId],
    ] as const) {
      if (!this.vinculos.some((v) => v.leadId === a && v.outroLeadId === b)) {
        this.empilhar(tx, this.vinculos, { leadId: a, outroLeadId: b });
      }
    }
  }

  async registrarHistorico(tx: Transacao, item: ItemHistorico): Promise<void> {
    this.empilhar(tx, this.historico, { ...item });
  }

  async historicoDoLead(leadId: Id): Promise<ItemHistorico[]> {
    return this.historico
      .filter((h) => h.leadId === leadId)
      .sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime());
  }

  async possiveisMesmoContato(leadId: Id): Promise<Id[]> {
    return this.vinculos.filter((v) => v.leadId === leadId).map((v) => v.outroLeadId);
  }
}
