import { conflito, criarEvento, falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import { controleDaEtapa, validarValorVenda, type ControleDaEtapa } from "../dominio/entrega.js";
import type { Etapa } from "../dominio/funil.js";
import { LIMITE_MOTIVO_PERDA, estadoPorCategoria, moverLead, type EstadoLead, type Lead } from "../dominio/lead.js";
import { DESCRICAO_RETOMADA, cancelarTarefa, novaTarefa } from "../dominio/tarefa.js";
import { novoMovimento, validarProxima, type ProximaAcao } from "../dominio/trabalho.js";
import { acessoAoLead, leadNaoEncontrado } from "./permissao-lead.js";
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

/** Quem age pelo portal: a conta da sessão e a conta do portal (quem age é a conta, nunca a pessoa). */
export interface AtorPortal {
  contaId: Id;
  contaPortalId: Id;
}

/** Quem move o lead: usuário interno, o sistema (exclusão de etapa, configuração) ou o portal. */
export type OrigemMovimento = AtorAtendimento | "sistema" | AtorPortal;

function ehPortal(ator: OrigemMovimento): ator is AtorPortal {
  return typeof ator === "object" && "contaPortalId" in ator;
}

/** Identidade do movimento: `atorId` (usuário interno), `atorContaPortalId` (portal) e quem vai para a auditoria. */
function identidadeDo(ator: OrigemMovimento): { atorId: Id | null; atorContaPortalId: Id | null; auditoria: Id | "sistema" } {
  if (ator === "sistema") return { atorId: null, atorContaPortalId: null, auditoria: "sistema" };
  if (ehPortal(ator)) return { atorId: null, atorContaPortalId: ator.contaPortalId, auditoria: ator.contaPortalId };
  return { atorId: ator.id, atorContaPortalId: null, auditoria: ator.id };
}

/** Motivo da correção do gestor: obrigatório, sem espaços nas pontas, até o limite do movimento. */
function validarMotivoCorrecao(motivo: string | undefined): Resultado<string> {
  const limpo = typeof motivo === "string" ? motivo.trim() : "";
  if (limpo.length === 0) return falha("VALIDACAO", "Informe o motivo da correção.", { campo: "motivoCorrecao" });
  if (limpo.length > LIMITE_MOTIVO_PERDA) return falha("VALIDACAO", "Motivo longo demais.", { campo: "motivoCorrecao" });
  return ok(limpo);
}

/**
 * Move o lead de etapa, no funil dele. Grava o lead, a auditoria e o evento `EtapaAlterada` no
 * outbox na mesma transação. Quem move: ver `acessoAoLead` (fora da visibilidade → `NAO_ENCONTRADO`;
 * enxerga mas não pode mexer → `SEM_PERMISSAO`). O motivo da perda fica só no lead.
 *
 * Plano 006, Tarefa C (D10): depois da entrega, no nível 3 da conta, só o parceiro move. Esta
 * porta responde `SEM_PERMISSAO` com `LEAD_COM_PARCEIRO` para qualquer um, inclusive o CEO; a
 * correção é do gestor, em `corrigirPeloGestor`, com motivo.
 *
 * Revisão final (item 2): a correção do gestor para GANHO muda a etapa e NÃO cria venda nesta fase
 * ("venda só existe com registro explícito"; origem GESTOR fica para a Fase 7). Teste:
 * `correcao_do_gestor_para_ganho_nao_cria_venda`. Não mudar o comportamento sem decisão.
 */
export class Etapas<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  /** Controle da etapa agora: sem entrega, a Mosaico move; entregue, quem decide é o nível do portal. */
  private async controleDo(lead: Lead, tx: Transacao): Promise<ControleDaEtapa> {
    if (lead.entregueEm === null) return "MOSAICO";
    return controleDaEtapa(lead, await this.deps.contas.nivelPortal(lead.contaId, tx));
  }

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
      if ((await this.controleDo(lead, tx)) === "PARCEIRO") {
        return falha("SEM_PERMISSAO", "Este lead está com o parceiro: só o parceiro move a etapa.", { motivo: "LEAD_COM_PARCEIRO" });
      }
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

  /**
   * Movimento do parceiro (plano 006, Tarefa C). Só lead da conta da sessão e já entregue; o que
   * não é assim responde `NAO_ENCONTRADO`. Lead encerrado não reabre pelo portal (`LEAD_ENCERRADO`).
   * Ir para GANHO exige valor (`VENDA_EXIGE_VALOR`) e nada muda se faltar. A venda é registrada
   * pelo chamador na MESMA transação (`tx`).
   */
  async moverPeloParceiro(
    leadId: Id,
    etapaId: Id,
    sessao: AtorPortal,
    opcoes: { motivoPerda?: string; valorCentavos?: unknown; requestId: string; tx?: Transacao; exigirGanho?: boolean },
  ): Promise<Resultado<LeadNaEtapa>> {
    const executar = async (tx: Transacao): Promise<Resultado<LeadNaEtapa>> => {
      const { funis } = this.deps;
      await funis.travarLead(tx, leadId);
      const lead = await funis.buscarLead(leadId, tx);
      if (!lead || lead.contaId !== sessao.contaId || lead.entregueEm === null) return leadNaoEncontrado();
      // Mesma etapa antes do estado: o segundo "Vendeu" (clique duplo) vê a etapa já ganha.
      if (etapaId === lead.etapaId) return conflito("LEAD_JA_NA_ETAPA", "O lead já está nesta etapa.", { campo: "etapaId" });
      const atual = await funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");
      if (estadoPorCategoria(atual.categoriaBase) !== "ABERTO") {
        return conflito("LEAD_ENCERRADO", "O lead está encerrado e não volta a ser movido pelo portal.", { campo: "etapaId" });
      }
      await funis.travarEtapa(tx, etapaId, "compartilhado");
      const destino = await funis.buscarEtapa(etapaId, tx);
      if (!destino || destino.funilId !== lead.funilId) {
        return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "etapaId" });
      }
      if (opcoes.exigirGanho && destino.categoriaBase !== "GANHO") {
        return falha("VALIDACAO", "A venda precisa ir para uma etapa de ganho.", { campo: "etapaGanhoId" });
      }
      if (destino.categoriaBase === "GANHO") {
        const valor = validarValorVenda(opcoes.valorCentavos);
        if (!valor.ok) return valor;
      }
      const r = await aplicarMovimento(this.deps, tx, { contaId: sessao.contaId, contaPortalId: sessao.contaPortalId }, lead, atual, destino, opcoes.motivoPerda, opcoes.requestId, {});
      if (!r.ok) return r;
      return ok({ lead: r.valor, etapa: destino, estado: estadoPorCategoria(destino.categoriaBase) });
    };
    return opcoes.tx ? executar(opcoes.tx) : this.deps.uow.executar(executar);
  }

  /**
   * Correção do gestor (plano 006, Tarefa C; D10/D11): só CEO ou gestor da conta (`podeRedistribuir`).
   * O motivo é obrigatório e vai só para o movimento. Tirar o lead de GANHO cancela a venda ativa,
   * com o mesmo motivo, na mesma transação. A auditoria usa a ação `lead.etapa.corrigida_pelo_gestor`.
   */
  async corrigirPeloGestor(
    leadId: Id,
    etapaId: Id,
    ator: AtorAtendimento,
    contexto: { motivoCorrecao: string; proxima?: ProximaAcao; requestId: string; tx?: Transacao },
  ): Promise<Resultado<LeadNaEtapa>> {
    const executar = async (tx: Transacao): Promise<Resultado<LeadNaEtapa>> => {
      const { funis } = this.deps;
      await funis.travarLead(tx, leadId);
      const lead = await funis.buscarLead(leadId, tx);
      const acesso = await acessoAoLead(this.deps, ator, lead, { paraEscrever: false, tx });
      if (!acesso.ok) return acesso;
      if (!lead) throw new Error("acessoAoLead aprovou lead inexistente");
      if (!this.deps.autorizacao.podeRedistribuir(ator, lead)) {
        return falha("SEM_PERMISSAO", "Só o gestor da conta corrige a etapa deste lead.");
      }
      const motivo = validarMotivoCorrecao(contexto.motivoCorrecao);
      if (!motivo.ok) return motivo;
      if (etapaId === lead.etapaId) return conflito("LEAD_JA_NA_ETAPA", "O lead já está nesta etapa.", { campo: "etapaId" });
      await funis.travarEtapa(tx, etapaId, "compartilhado");
      const destino = await funis.buscarEtapa(etapaId, tx);
      if (!destino || destino.funilId !== lead.funilId) {
        return falha("NAO_ENCONTRADO", "Etapa não encontrada no funil do lead.", { campo: "etapaId" });
      }
      const atual = await funis.buscarEtapa(lead.etapaId, tx);
      if (!atual) throw new Error("lead aponta para etapa inexistente");
      const r = await aplicarMovimento(this.deps, tx, ator, lead, atual, destino, motivo.valor, contexto.requestId, {
        proxima: contexto.proxima,
        correcao: { motivo: motivo.valor },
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
 * - Lead que sai de GANHO (plano 006, Tarefa C): a venda ativa é cancelada pelo hook `vendas`, na
 *   mesma transação, com o motivo do movimento (a correção, ou um código fixo).
 * - Ator de portal: grava `atorContaPortalId` no movimento e `contaPortalId` na auditoria.
 */
export async function aplicarMovimento<U extends { id: Id }>(
  deps: DependenciasAtendimento<U>,
  tx: Transacao,
  ator: OrigemMovimento,
  lead: Lead,
  atual: Etapa,
  destino: Etapa,
  motivo: string | undefined,
  requestId: string,
  opcoes: { proxima?: ProximaAcao | undefined; reaberturaPeloSistema?: boolean; correcao?: { motivo: string } } = {},
): Promise<Resultado<Lead>> {
  const movido = moverLead(lead, atual, destino, motivo, deps.relogio);
  if (!movido.ok) return movido;
  const estavaAberto = estadoPorCategoria(atual.categoriaBase) === "ABERTO";
  const ficaAberto = estadoPorCategoria(destino.categoriaBase) === "ABERTO";
  const quem = identidadeDo(ator);

  const auditar = (acao: string, alvo: { tipo: string; id: Id }, metadados: Record<string, string>) =>
    deps.auditoria.registrar(tx, {
      atorId: quem.auditoria,
      acao,
      alvoTipo: alvo.tipo,
      alvoId: alvo.id,
      requestId,
      metadados,
    });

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
      await auditar(ACOES.tarefaCancelada, { tipo: "tarefa", id: aberta.id }, { leadId: lead.id, motivo: "LEAD_ENCERRADO" });
    }
  }
  // Saiu de GANHO: a venda ativa do lead é cancelada na mesma transação (módulo `vendas`, por porta).
  if (atual.categoriaBase === "GANHO" && destino.categoriaBase !== "GANHO") {
    await deps.vendas.cancelarDoLead(tx, lead.id, opcoes.correcao?.motivo ?? "ETAPA_ALTERADA", quem.auditoria, requestId);
  }
  if (reabertura) {
    await deps.distribuicao.salvarTarefa(tx, reabertura);
    await auditar(ACOES.tarefaCriada, { tipo: "tarefa", id: reabertura.id }, {
      leadId: lead.id,
      tipo: reabertura.tipo,
      vencimento: reabertura.vencimento.toISOString(),
    });
  }
  await deps.trabalho.registrarMovimento(
    tx,
    novoMovimento(
      {
        leadId: lead.id,
        tipo: "ETAPA",
        atorId: quem.atorId,
        atorContaPortalId: quem.atorContaPortalId,
        etapaAnteriorId: atual.id,
        etapaId: destino.id,
        correcaoGestor: opcoes.correcao !== undefined,
        motivoCorrecao: opcoes.correcao?.motivo ?? null,
      },
      deps.relogio,
    ),
  );
  const acao = opcoes.correcao !== undefined ? ACOES.leadCorrigidoPeloGestor : ACOES.leadEtapaAlterada;
  await auditar(acao, { tipo: "lead", id: lead.id }, {
    funilId: lead.funilId,
    etapaAnteriorId: atual.id,
    categoriaAnterior: atual.categoriaBase,
    etapaId: destino.id,
    categoria: destino.categoriaBase,
    comMotivo: String(movido.valor.lead.motivoPerda !== null),
    ...(ehPortal(ator) ? { origem: "PORTAL" } : {}),
  });
  await deps.outbox.registrar(tx, criarEvento(movido.valor.tipoEvento, movido.valor.dadosEvento, deps.relogio));
  return ok(movido.valor.lead);
}
