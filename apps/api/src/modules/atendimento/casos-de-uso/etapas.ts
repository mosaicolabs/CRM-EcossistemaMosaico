import { criarEvento, falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import type { Etapa } from "../dominio/funil.js";
import { estadoPorCategoria, moverLead, type EstadoLead, type Lead } from "../dominio/lead.js";
import { auditar } from "./comum.js";
import { podeMexerNoLead } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento } from "./portas.js";

export interface LeadNaEtapa {
  lead: Lead;
  etapa: Etapa;
  estado: EstadoLead;
}

export interface ContextoMover {
  requestId: string;
  /** Transação de quem chama (mesma unidade de trabalho); sem ela, abre uma nova. */
  tx?: Transacao;
}

const leadNaoEncontrado = () => falha("NAO_ENCONTRADO", "Lead não encontrado.");

/**
 * Move o lead de etapa, no funil dele. Grava o lead, a auditoria e o evento `EtapaAlterada` no
 * outbox na mesma transação. Quem move: ver `podeMexerNoLead`. O motivo da perda fica só no lead.
 */
export class Etapas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async mover(
    leadId: Id,
    etapaId: Id,
    ator: AtorAtendimento,
    motivo: string | undefined,
    contexto: ContextoMover,
  ): Promise<Resultado<LeadNaEtapa>> {
    const executar = async (tx: Transacao): Promise<Resultado<LeadNaEtapa>> => {
      const { funis } = this.deps;
      await funis.travarLead(tx, leadId);
      const lead = await funis.buscarLead(leadId, tx);
      if (!lead || !podeMexerNoLead(this.deps.autorizacao, ator, lead)) return leadNaoEncontrado();
      // Destino = etapa atual: responde antes de travar a etapa. Travar a etapa atual (que o lead
      // já referencia) depois do lead invertia a ordem da exclusão de etapa (etapa → leads) e
      // podia dar deadlock (40P01).
      if (etapaId === lead.etapaId) return falha("CONFLITO", "O lead já está nesta etapa.", { campo: "etapaId" });
      // Trava compartilhada: a etapa de destino não some (exclusão) nem muda de categoria até o commit.
      await funis.travarEtapa(tx, etapaId, "compartilhado");
      const destino = await funis.buscarEtapa(etapaId, tx);
      if (!destino || destino.funilId !== lead.funilId) {
        return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "etapaId" });
      }
      const atual = await funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");
      const r = await aplicarMovimento(this.deps, tx, ator, lead, atual, destino, motivo, contexto.requestId);
      if (!r.ok) return r;
      return ok({ lead: r.valor, etapa: destino, estado: estadoPorCategoria(destino.categoriaBase) });
    };
    return contexto.tx ? executar(contexto.tx) : this.deps.uow.executar(executar);
  }
}

/**
 * Aplica o movimento já autorizado: grava o lead, audita (ids e categorias, nunca o motivo) e
 * registra o `EtapaAlterada` no outbox, tudo na transação recebida. Usado também na exclusão de
 * etapa com leads.
 */
export async function aplicarMovimento<U extends { id: Id }>(
  deps: DependenciasAtendimento<U>,
  tx: Transacao,
  ator: AtorAtendimento | "sistema",
  lead: Lead,
  atual: Etapa,
  destino: Etapa,
  motivo: string | undefined,
  requestId: string,
): Promise<Resultado<Lead>> {
  const movido = moverLead(lead, atual, destino, motivo, deps.relogio);
  if (!movido.ok) return movido;
  await deps.funis.salvarLead(tx, movido.valor.lead);
  await auditar(deps.auditoria, tx, ator, ACOES.leadEtapaAlterada, { tipo: "lead", id: lead.id }, requestId, {
    funilId: lead.funilId,
    etapaAnteriorId: atual.id,
    categoriaAnterior: atual.categoriaBase,
    etapaId: destino.id,
    categoria: destino.categoriaBase,
    comMotivo: String(movido.valor.lead.motivoPerda !== null),
  });
  await deps.outbox.registrar(tx, criarEvento(movido.valor.tipoEvento, movido.valor.dadosEvento, deps.relogio));
  return ok(movido.valor.lead);
}
