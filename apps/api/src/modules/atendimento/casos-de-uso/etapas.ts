import { conflito, criarEvento, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import type { Etapa } from "../dominio/funil.js";
import { estadoPorCategoria, moverLead, type EstadoLead, type Lead } from "../dominio/lead.js";
import { DESCRICAO_RETOMADA, cancelarTarefa, novaTarefa } from "../dominio/tarefa.js";
import { novoMovimento, validarProxima, type ProximaAcao } from "../dominio/trabalho.js";
import { auditar } from "./comum.js";
import { acessoAoLead } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento } from "./portas.js";

export interface LeadNaEtapa {
  lead: Lead;
  etapa: Etapa;
  estado: EstadoLead;
}

export interface ContextoMover {
  requestId: string;
  /** Obrigatória ao reabrir um lead GANHO/PERDIDO (todo lead aberto tem uma tarefa aberta). */
  proxima?: ProximaAcao;
  /** Transação de quem chama (mesma unidade de trabalho); sem ela, abre uma nova. */
  tx?: Transacao;
}

/**
 * Move o lead de etapa, no funil dele. Grava o lead, a auditoria e o evento `EtapaAlterada` no
 * outbox na mesma transação. Quem move: ver `acessoAoLead` (fora da visibilidade → `NAO_ENCONTRADO`;
 * enxerga mas não pode mexer → `SEM_PERMISSAO`). O motivo da perda fica só no lead.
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
      const acesso = await acessoAoLead(this.deps, ator, lead, { paraEscrever: true, tx });
      if (!acesso.ok) return acesso;
      if (!lead) throw new Error("acessoAoLead aprovou lead inexistente");
      // Destino = etapa atual: responde antes de travar a etapa. Travar a etapa atual (que o lead
      // já referencia) depois do lead invertia a ordem da exclusão de etapa (etapa → leads) e
      // podia dar deadlock (40P01).
      if (etapaId === lead.etapaId) return conflito("LEAD_JA_NA_ETAPA", "O lead já está nesta etapa.", { campo: "etapaId" });
      // Trava compartilhada: a etapa de destino não some (exclusão) nem muda de categoria até o commit.
      await funis.travarEtapa(tx, etapaId, "compartilhado");
      const destino = await funis.buscarEtapa(etapaId, tx);
      if (!destino || destino.funilId !== lead.funilId) {
        return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "etapaId" });
      }
      const atual = await funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");
      const r = await aplicarMovimento(this.deps, tx, ator, lead, atual, destino, motivo, contexto.requestId, {
        proxima: contexto.proxima,
      });
      if (!r.ok) return r;
      return ok({ lead: r.valor, etapa: destino, estado: estadoPorCategoria(destino.categoriaBase) });
    };
    return contexto.tx ? executar(contexto.tx) : this.deps.uow.executar(executar);
  }
}

/**
 * Aplica o movimento já autorizado: grava o lead, audita (ids e categorias, nunca o motivo),
 * registra o movimento na linha do tempo e o `EtapaAlterada` no outbox, tudo na transação
 * recebida. Usado também na exclusão de etapa com leads e no encerramento pela conclusão de tarefa.
 *
 * - Lead que se encerra (destino GANHO/PERDIDO): a tarefa aberta é CANCELADA na mesma transação
 *   (encerrada sem ter sido feita; a conclusão com encerramento conclui antes de mover). O lead já
 *   está travado por quem chama, então a ordem lead → tarefa se mantém.
 * - Lead que reabre (de GANHO/PERDIDO para NOVO/EM_ANDAMENTO): exige `proxima`, que vira a tarefa
 *   aberta (todo lead aberto tem exatamente uma). Na exclusão de etapa com leads (`reaberturaPeloSistema`),
 *   quem move é a configuração, não o atendimento: entra a tarefa do sistema `DESCRICAO_RETOMADA`,
 *   vencendo no instante (o alerta de prazo avisa o responsável na próxima verificação).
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
  opcoes: { proxima?: ProximaAcao | undefined; reaberturaPeloSistema?: boolean } = {},
): Promise<Resultado<Lead>> {
  const movido = moverLead(lead, atual, destino, motivo, deps.relogio);
  if (!movido.ok) return movido;
  const estavaAberto = estadoPorCategoria(atual.categoriaBase) === "ABERTO";
  const ficaAberto = estadoPorCategoria(destino.categoriaBase) === "ABERTO";
  const atorId = ator === "sistema" ? null : ator.id;

  let reabertura: ReturnType<typeof novaTarefa> | null = null;
  if (!estavaAberto && ficaAberto && !opcoes.proxima && opcoes.reaberturaPeloSistema) {
    reabertura = novaTarefa(
      { leadId: lead.id, tipo: "PROXIMA_ACAO", descricao: DESCRICAO_RETOMADA, vencimento: deps.relogio.agora() },
      deps.relogio,
    );
  } else if (!estavaAberto && ficaAberto) {
    if (!opcoes.proxima) {
      return falha("VALIDACAO", "Para reabrir o lead, informe a próxima ação.", { campo: "proxima" });
    }
    const p = validarProxima(opcoes.proxima, deps.relogio.agora());
    if (!p.ok) return p;
    reabertura = novaTarefa({ leadId: lead.id, ...p.valor }, deps.relogio);
  }

  await deps.funis.salvarLead(tx, movido.valor.lead);
  if (!ficaAberto) {
    const aberta = await deps.distribuicao.tarefaAbertaDoLead(lead.id, tx);
    if (aberta) {
      await deps.distribuicao.travarTarefa(tx, aberta.id);
      await deps.distribuicao.salvarTarefa(tx, cancelarTarefa(aberta, deps.relogio));
      await auditar(deps.auditoria, tx, ator, ACOES.tarefaCancelada, { tipo: "tarefa", id: aberta.id }, requestId, {
        leadId: lead.id,
        motivo: "LEAD_ENCERRADO",
      });
    }
  }
  if (reabertura) {
    await deps.distribuicao.salvarTarefa(tx, reabertura);
    await auditar(deps.auditoria, tx, ator, ACOES.tarefaCriada, { tipo: "tarefa", id: reabertura.id }, requestId, {
      leadId: lead.id,
      tipo: reabertura.tipo,
      vencimento: reabertura.vencimento.toISOString(),
    });
  }
  await deps.trabalho.registrarMovimento(
    tx,
    novoMovimento({ leadId: lead.id, tipo: "ETAPA", atorId, etapaAnteriorId: atual.id, etapaId: destino.id }, deps.relogio),
  );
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
