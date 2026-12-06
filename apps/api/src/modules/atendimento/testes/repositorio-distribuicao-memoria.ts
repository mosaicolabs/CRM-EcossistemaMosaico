import type { Id, Transacao } from "@mosaico-crm/kernel";
import { aoDesfazer } from "@mosaico-crm/kernel/testes";
import { ConflitoDeUnicidade } from "../casos-de-uso/portas.js";
import type { PosicaoDeTarefa, RepositorioDistribuicao } from "../casos-de-uso/portas-distribuicao.js";
import type { Tarefa } from "../dominio/tarefa.js";

/** Rodízio e tarefas em memória, com a regra do banco: no máximo uma tarefa ABERTA por lead. */
export class RepositorioDistribuicaoEmMemoria implements RepositorioDistribuicao {
  private readonly ponteiros = new Map<Id, Id | null>();
  readonly tarefas = new Map<Id, Tarefa>();

  async travarRodizio(tx: Transacao, filaId: Id): Promise<Id | null> {
    if (!this.ponteiros.has(filaId)) {
      this.ponteiros.set(filaId, null);
      aoDesfazer(tx, () => {
        this.ponteiros.delete(filaId);
      });
    }
    return this.ponteiros.get(filaId) ?? null;
  }

  async gravarRodizio(tx: Transacao, filaId: Id, usuarioId: Id): Promise<void> {
    const anterior = this.ponteiros.get(filaId) ?? null;
    this.ponteiros.set(filaId, usuarioId);
    aoDesfazer(tx, () => {
      this.ponteiros.set(filaId, anterior);
    });
  }

  async salvarTarefa(tx: Transacao, t: Tarefa): Promise<void> {
    if (
      t.estado === "ABERTA" &&
      [...this.tarefas.values()].some((o) => o.id !== t.id && o.leadId === t.leadId && o.estado === "ABERTA")
    ) {
      throw new ConflitoDeUnicidade();
    }
    const anterior = this.tarefas.get(t.id);
    this.tarefas.set(t.id, anterior ? { ...anterior, ...t, leadId: anterior.leadId, tipo: anterior.tipo } : { ...t });
    aoDesfazer(tx, () => {
      if (anterior) this.tarefas.set(t.id, anterior);
      else this.tarefas.delete(t.id);
    });
  }

  async buscarTarefa(id: Id): Promise<Tarefa | null> {
    const t = this.tarefas.get(id);
    return t ? { ...t } : null;
  }

  async travarTarefa(): Promise<void> {
    // Em memória as unidades de trabalho de teste não concorrem.
  }

  async tarefaAbertaDoLead(leadId: Id): Promise<Tarefa | null> {
    const t = [...this.tarefas.values()].find((x) => x.leadId === leadId && x.estado === "ABERTA");
    return t ? { ...t } : null;
  }

  async vencidasSemAlerta(
    instante: Date,
    limite: number,
    depois?: PosicaoDeTarefa,
  ): Promise<Array<{ tarefaId: Id; leadId: Id; vencimento: Date }>> {
    const ordem = (a: { vencimento: Date; id: Id }, b: { vencimento: Date; id: Id }) =>
      a.vencimento.getTime() - b.vencimento.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    return [...this.tarefas.values()]
      .filter((t) => t.estado === "ABERTA" && t.prazoEstouradoEm === null && t.vencimento.getTime() <= instante.getTime())
      .filter((t) => depois === undefined || ordem(t, depois) > 0)
      .sort(ordem)
      .slice(0, limite)
      .map((t) => ({ tarefaId: t.id, leadId: t.leadId, vencimento: t.vencimento }));
  }
}
