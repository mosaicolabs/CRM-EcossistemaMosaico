import { criarEvento, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { DESCRICAO_ACOMPANHAMENTO_ENTREGA, podeEntregar, validarAcompanhamento } from "../dominio/entrega.js";
import { LEAD_ENTREGUE, type DadosLeadEntregue } from "../dominio/eventos.js";
import { estadoPorCategoria, type Lead } from "../dominio/lead.js";
import { cancelarTarefa, novaTarefa } from "../dominio/tarefa.js";
import { auditar } from "./comum.js";
import { acessoAoLead } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento } from "./portas.js";

export interface PedidoEntrega {
  /** Quando o acompanhamento do lead entregue vence (até um ano à frente). */
  acompanharEm: Date;
  requestId: string;
  /** Transação de quem chama; sem ela, abre uma nova. */
  tx?: Transacao;
}

/**
 * Entrega do lead ao parceiro (plano 006, Tarefa C). Só lead de COMPRADOR_PARCEIRO, aberto e ainda
 * não entregue. A entrega não muda a etapa: grava `entregueEm`/`entreguePorId`, cancela a próxima
 * ação aberta e cria a tarefa de ACOMPANHAMENTO (o lead continua com exatamente uma tarefa aberta).
 * Auditoria e evento `LeadEntregue` só com ids. Quem entrega: ver `acessoAoLead` (escrita).
 */
export class Entrega<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async entregar(leadId: Id, ator: AtorAtendimento, pedido: PedidoEntrega): Promise<Resultado<{ lead: Lead }>> {
    const executar = async (tx: Transacao): Promise<Resultado<{ lead: Lead }>> => {
      const { funis, distribuicao, relogio, outbox } = this.deps;
      await funis.travarLead(tx, leadId);
      const lead = await funis.buscarLead(leadId, tx);
      const acesso = await acessoAoLead(this.deps, ator, lead, { paraEscrever: true, tx });
      if (!acesso.ok) return acesso;
      if (!lead) throw new Error("acessoAoLead aprovou lead inexistente");
      const atual = await funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");

      const pode = podeEntregar(lead, estadoPorCategoria(atual.categoriaBase));
      if (!pode.ok) return pode;
      const vencimento = validarAcompanhamento(pedido.acompanharEm, relogio.agora());
      if (!vencimento.ok) return vencimento;

      const agora = relogio.agora();
      const entregue: Lead = { ...lead, entregueEm: agora, entreguePorId: ator.id };
      await funis.salvarLead(tx, entregue);

      // A próxima ação aberta sai (encerrada pela entrega); o acompanhamento assume a vaga.
      const aberta = await distribuicao.tarefaAbertaDoLead(lead.id, tx);
      if (aberta) {
        await distribuicao.travarTarefa(tx, aberta.id);
        await distribuicao.salvarTarefa(tx, cancelarTarefa(aberta, relogio));
        await auditar(this.deps.auditoria, tx, ator, ACOES.tarefaCancelada, { tipo: "tarefa", id: aberta.id }, pedido.requestId, {
          leadId: lead.id,
          motivo: "LEAD_ENTREGUE",
        });
      }
      const acompanhamento = novaTarefa(
        { leadId: lead.id, tipo: "ACOMPANHAMENTO", descricao: DESCRICAO_ACOMPANHAMENTO_ENTREGA, vencimento: vencimento.valor },
        relogio,
      );
      await distribuicao.salvarTarefa(tx, acompanhamento);
      await auditar(this.deps.auditoria, tx, ator, ACOES.tarefaCriada, { tipo: "tarefa", id: acompanhamento.id }, pedido.requestId, {
        leadId: lead.id,
        tipo: acompanhamento.tipo,
        vencimento: acompanhamento.vencimento.toISOString(),
      });

      await auditar(this.deps.auditoria, tx, ator, ACOES.leadEntregue, { tipo: "lead", id: lead.id }, pedido.requestId, {
        funilId: lead.funilId,
      });
      const dados: DadosLeadEntregue = { leadId: lead.id, contaId: lead.contaId, entreguePorId: ator.id };
      await outbox.registrar(tx, criarEvento(LEAD_ENTREGUE, dados, relogio));
      return ok({ lead: entregue });
    };
    return pedido.tx ? executar(pedido.tx) : this.deps.uow.executar(executar);
  }
}

