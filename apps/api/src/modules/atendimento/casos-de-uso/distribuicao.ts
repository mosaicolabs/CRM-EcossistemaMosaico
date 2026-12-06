import { conflito, criarEvento, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import {
  LEAD_ATRIBUIDO,
  LEAD_NA_RESERVA,
  PRAZO_ESTOURADO,
  type DadosLeadAtribuido,
  type DadosLeadNaReserva,
  type DadosPrazoEstourado,
  type MotivoAtribuicao,
  type MotivoReserva,
} from "../dominio/eventos.js";
import { filaAtendeDestino, filaOperando, type Fila } from "../dominio/fila.js";
import { estadoPorCategoria, type Lead } from "../dominio/lead.js";
import { proximoDoRodizio } from "../dominio/rodizio.js";
import { DESCRICAO_PRIMEIRO_CONTATO, novaTarefa } from "../dominio/tarefa.js";
import { novoMovimento } from "../dominio/trabalho.js";
import { auditar, salvarTratando } from "./comum.js";
import { Filas, Horario } from "./consultas.js";
import { acessoAoLead } from "./permissao-lead.js";
import type { AtorAtendimento, DependenciasAtendimento } from "./portas.js";

/** Resultado da distribuição inicial. */
export interface AtribuicaoFeita {
  /** O atendente da carteira, o CEO dono da reserva, ou `null` se não há CEO ativo (lead sem dono, nunca perdido). */
  responsavelId: Id | null;
  /** A fila de origem, a `FilaReserva`, ou `null` se a reserva ainda não existe. */
  filaUsada: Id | null;
  naReserva: boolean;
  tarefaId: Id;
  vencimento: Date;
}

/** Resultado da redistribuição manual. */
export interface RedistribuicaoFeita {
  responsavelId: Id;
  filaUsada: Id | null;
  naReserva: boolean;
}

export interface ContextoDistribuicao {
  /** Correlação da auditoria (o `requestId` da porta pública ou da rota). */
  requestId?: string;
}

const REQUEST_ID_SISTEMA = "distribuicao";

/**
 * Escolhe o próximo do rodízio na carteira da fila: trava o ponteiro (mesma transação), lê quem
 * está disponível agora (`Filas.atendentesDisponiveis`, que já exige fila operando, usuário ATIVO,
 * apto às contas, interruptor ligado e dentro do horário dele) e grava o novo ponteiro.
 */
export async function escolherNaFila<U extends { id: Id }>(
  deps: DependenciasAtendimento<U>,
  filas: Filas<U>,
  tx: Transacao,
  filaId: Id,
  instante: Date,
  excluir: Id | null = null,
): Promise<Id | null> {
  const ultimo = await deps.distribuicao.travarRodizio(tx, filaId);
  const disponiveis = (await filas.atendentesDisponiveis(filaId, instante, tx)).map((u) => u.id);
  const carteira = (await deps.repo.listarMembros(filaId, tx)).map((m) => m.usuarioId);
  const escolhido = proximoDoRodizio(carteira, disponiveis, ultimo, excluir);
  if (escolhido) await deps.distribuicao.gravarRodizio(tx, filaId, escolhido, deps.relogio.agora());
  return escolhido;
}

/** Vencimento útil a partir do prazo de primeiro contato da primeira fila configurada da lista. */
export async function vencimentoUtil<U extends { id: Id }>(
  horario: Horario<U>,
  tx: Transacao,
  candidatas: ReadonlyArray<Fila | null>,
  instante: Date,
): Promise<Date> {
  for (const f of candidatas) {
    if (!f || f.horario === null || f.horario.length === 0 || f.prazoPrimeiroContatoMin === null) continue;
    const r = await horario.somarPrazoUtil(f.id, instante, f.prazoPrimeiroContatoMin, tx);
    if (r.ok) return r.valor;
  }
  // Nenhuma fila com horário e prazo (ex.: reserva ainda sem configuração em produção): vence já,
  // para o alerta sair na próxima verificação. O lead nunca fica sem prazo.
  return instante;
}

/** Evento `LeadAtribuido` (só ids e enums). */
export function eventoLeadAtribuido(dados: DadosLeadAtribuido, deps: Pick<DependenciasAtendimento, "relogio">) {
  return criarEvento(LEAD_ATRIBUIDO, dados, deps.relogio);
}

/**
 * Distribuição do lead (T1.5): rodízio dentro da carteira da fila, com fallback para a
 * `FilaReserva`, e a tarefa `PROXIMA_ACAO` inicial com vencimento útil. Também a redistribuição
 * manual pelo gestor.
 */
export class Distribuicao<U extends { id: Id }> {
  private readonly filas: Filas<U>;
  private readonly horario: Horario<U>;

  constructor(private readonly deps: DependenciasAtendimento<U>) {
    this.filas = new Filas(deps);
    this.horario = new Horario(deps);
  }

  /**
   * `Distribuicao.atribuir(tx, lead, instante) -> {responsavelId, filaUsada}`, na transação de
   * quem chama (a captação: tudo numa unidade de trabalho). O `lead` traz a fila de origem
   * (`filaId`, a da chave); pode ainda não estar gravado: este método grava o lead (cria ou
   * atualiza) com o responsável, cria a tarefa inicial, audita e registra os eventos no outbox.
   *
   * - Fila operando e atendendo a jornada/conta do lead: próximo disponível no rodízio.
   * - Fila INATIVA, sem configuração, que não cobre mais a jornada/conta, ou ninguém disponível:
   *   `FilaReserva`, com o CEO dono da reserva (sem filtro de disponibilidade nem de horário). Sem
   *   CEO ativo, o lead fica na reserva sem dono, e o alerta sai mesmo assim. Nunca recusa o lead.
   * - Vencimento: prazo de primeiro contato da fila de origem em horário útil (ou o da reserva,
   *   se a origem não tem configuração; sem nenhuma, vence no próprio instante).
   *
   * Eventos (só ids): `LeadAtribuido` quando há responsável; `LeadNaReserva` quando vai à reserva.
   */
  async atribuir(
    tx: Transacao,
    lead: Lead,
    instante: Date,
    contexto: ContextoDistribuicao = {},
  ): Promise<Resultado<AtribuicaoFeita>> {
    const { deps } = this;
    const requestId = contexto.requestId ?? REQUEST_ID_SISTEMA;
    if (!lead.filaId) return falha("VALIDACAO", "O lead não tem fila de origem.", { campo: "filaId" });
    const fila = await deps.repo.buscarFila(lead.filaId, tx);
    if (!fila || fila.reserva) return falha("VALIDACAO", "Fila de origem inválida.", { campo: "filaId" });
    if (await deps.distribuicao.tarefaAbertaDoLead(lead.id, tx)) {
      return conflito("LEAD_JA_DISTRIBUIDO", "O lead já foi distribuído.");
    }

    let responsavelId: Id | null = null;
    let motivoReserva: MotivoReserva = "FILA_FORA_DE_OPERACAO";
    // Defesa em profundidade: a chave só ativa com fila operando e coerente, mas a fila pode ter
    // sido desativada depois. Fora de operação = ninguém disponível.
    if (filaOperando(fila) && filaAtendeDestino(fila, lead)) {
      motivoReserva = "NINGUEM_DISPONIVEL";
      responsavelId = await escolherNaFila(deps, this.filas, tx, fila.id, instante);
    }

    let reserva: Fila | null = null;
    let filaUsada: Id | null = fila.id;
    const naReserva = responsavelId === null;
    if (naReserva) {
      reserva = await deps.repo.buscarFilaReserva(tx);
      filaUsada = reserva?.id ?? null;
      responsavelId = await this.donoDaReserva(tx, reserva);
    }

    const vencimento = await vencimentoUtil(this.horario, tx, [fila, reserva], instante);
    const atribuido: Lead = { ...lead, responsavelId, naReserva, atualizadoEm: deps.relogio.agora() };
    await deps.funis.salvarLead(tx, atribuido);
    const tarefa = novaTarefa(
      { leadId: lead.id, tipo: "PROXIMA_ACAO", descricao: DESCRICAO_PRIMEIRO_CONTATO, vencimento },
      deps.relogio,
    );
    const salvo = await salvarTratando(() => deps.distribuicao.salvarTarefa(tx, tarefa), "LEAD_JA_TEM_TAREFA_ABERTA", "O lead já tem tarefa aberta.");
    if (!salvo.ok) return salvo;

    await deps.trabalho.registrarMovimento(
      tx,
      novoMovimento({ leadId: lead.id, tipo: "ATRIBUICAO", responsavelId, filaId: filaUsada, naReserva, motivo: "ATRIBUICAO_INICIAL" }, deps.relogio),
    );
    const alvo = { tipo: "lead", id: lead.id };
    await auditar(deps.auditoria, tx, "sistema", ACOES.leadAtribuido, alvo, requestId, {
      filaId: fila.id,
      filaUsada: filaUsada ?? "nenhuma",
      responsavelId: responsavelId ?? "nenhum",
      naReserva: String(naReserva),
    });
    await auditar(deps.auditoria, tx, "sistema", ACOES.tarefaCriada, { tipo: "tarefa", id: tarefa.id }, requestId, {
      leadId: lead.id,
      tipo: tarefa.tipo,
      vencimento: vencimento.toISOString(),
    });

    if (responsavelId && filaUsada) {
      await deps.outbox.registrar(
        tx,
        eventoLeadAtribuido(
          {
            leadId: lead.id,
            responsavelId,
            filaUsada,
            jornada: lead.jornada,
            contaId: lead.contaId,
            motivo: "ATRIBUICAO_INICIAL",
            responsavelAnteriorId: null,
            atorId: null,
          },
          deps,
        ),
      );
    }
    if (naReserva) {
      const gestorIds = await deps.usuarios.gestoresDoLead(lead.jornada, lead.contaId, tx);
      await auditar(deps.auditoria, tx, "sistema", ACOES.leadNaReserva, alvo, requestId, {
        filaId: fila.id,
        motivo: motivoReserva,
      });
      const dados: DadosLeadNaReserva = {
        leadId: lead.id,
        filaId: fila.id,
        filaReservaId: reserva?.id ?? null,
        responsavelId,
        jornada: lead.jornada,
        contaId: lead.contaId,
        motivo: motivoReserva,
        gestorIds,
      };
      await deps.outbox.registrar(tx, criarEvento(LEAD_NA_RESERVA, dados, deps.relogio));
    }

    return ok({ responsavelId, filaUsada, naReserva, tarefaId: tarefa.id, vencimento });
  }

  /**
   * `Distribuicao.redistribuir(leadId, novoResponsavelId, gestor)`. Gestor: CEO; GESTOR_AFILIADOS
   * em lead AFILIADO; GESTOR_PARCEIRO só em lead de conta da carteira dele. O alvo é membro ATIVO
   * da carteira da fila de origem do lead (apto às contas dela) ou o CEO ativo (reserva); a
   * disponibilidade do momento não conta (decisão do gestor). O histórico fica na auditoria e no
   * `LeadAtribuido` (motivo `REDISTRIBUICAO_MANUAL`); a tarefa aberta continua a mesma, agora
   * do novo responsável.
   */
  async redistribuir(
    leadId: Id,
    novoResponsavelId: Id,
    gestor: AtorAtendimento,
    contexto: { requestId: string },
  ): Promise<Resultado<RedistribuicaoFeita>> {
    const { deps } = this;
    return deps.uow.executar(async (tx) => {
      await deps.funis.travarLead(tx, leadId);
      const lead = await deps.funis.buscarLead(leadId, tx);
      // Mesma visibilidade da fila e da ficha: quem não enxerga o lead não aprende que ele existe.
      const acesso = await acessoAoLead(deps, gestor, lead, { paraEscrever: false, tx });
      if (!acesso.ok) return acesso;
      if (!lead) throw new Error("acessoAoLead aprovou lead inexistente");
      if (!deps.autorizacao.podeRedistribuir(gestor, lead)) {
        return falha("SEM_PERMISSAO", "Sem permissão para redistribuir este lead.");
      }
      const etapa = await deps.funis.buscarEtapa(lead.etapaId, tx);
      if (!etapa || estadoPorCategoria(etapa.categoriaBase) !== "ABERTO") {
        return conflito("LEAD_ENCERRADO_REDISTRIBUIR", "Lead encerrado não é redistribuído.");
      }
      if (lead.responsavelId === novoResponsavelId) {
        return conflito("JA_E_RESPONSAVEL", "Este já é o responsável pelo lead.", { campo: "responsavelId" });
      }
      const destino = await this.destinoDaRedistribuicao(tx, lead, novoResponsavelId);
      if (!destino) {
        return falha("VALIDACAO", "O novo responsável não está na carteira da fila do lead.", {
          campo: "responsavelId",
        });
      }
      const novo: Lead = {
        ...lead,
        responsavelId: novoResponsavelId,
        naReserva: destino.naReserva,
        atualizadoEm: deps.relogio.agora(),
      };
      await deps.funis.salvarLead(tx, novo);
      await registrarRedistribuicao(deps, tx, {
        lead,
        novoResponsavelId,
        filaUsada: destino.filaUsada,
        naReserva: destino.naReserva,
        motivo: "REDISTRIBUICAO_MANUAL",
        ator: gestor,
        requestId: contexto.requestId,
      });
      // A tarefa continua a mesma e a marca de alerta também (o verificador não alerta de novo).
      // Se o prazo já tinha estourado, o NOVO responsável recebe o `PrazoEstourado` agora, só ele
      // (os gestores já foram alertados na primeira vez): emitido direto, na mesma transação.
      const aberta = await deps.distribuicao.tarefaAbertaDoLead(lead.id, tx);
      if (aberta && aberta.prazoEstouradoEm !== null) {
        const dados: DadosPrazoEstourado = {
          tarefaId: aberta.id,
          leadId: lead.id,
          responsavelId: novoResponsavelId,
          filaId: novo.filaId,
          naReserva: novo.naReserva,
          jornada: novo.jornada,
          contaId: novo.contaId,
          vencimento: aberta.vencimento.toISOString(),
          gestorIds: [],
        };
        await deps.outbox.registrar(tx, criarEvento(PRAZO_ESTOURADO, dados, deps.relogio));
      }
      return ok({ responsavelId: novoResponsavelId, filaUsada: destino.filaUsada, naReserva: destino.naReserva });
    });
  }

  /** O CEO dono da reserva: CEO ativo da carteira dela (rodízio entre eles), ou o CEO ativo mais antigo. */
  private async donoDaReserva(tx: Transacao, reserva: Fila | null): Promise<Id | null> {
    const { deps } = this;
    if (reserva) {
      const ultimo = await deps.distribuicao.travarRodizio(tx, reserva.id);
      const carteira: Id[] = [];
      const ceos: Id[] = [];
      for (const m of await deps.repo.listarMembros(reserva.id, tx)) {
        carteira.push(m.usuarioId);
        const u = await deps.usuarios.buscar(m.usuarioId, tx);
        if (u && deps.usuarios.ehCeoAtivo(u)) ceos.push(u.id);
      }
      // Sem filtro de disponibilidade nem horário: a reserva sempre tem dono.
      const escolhido = proximoDoRodizio(carteira, ceos, ultimo);
      if (escolhido) {
        await deps.distribuicao.gravarRodizio(tx, reserva.id, escolhido, deps.relogio.agora());
        return escolhido;
      }
    }
    return (await deps.usuarios.primeiroCeoAtivo(tx))?.id ?? null;
  }

  private async destinoDaRedistribuicao(
    tx: Transacao,
    lead: Lead,
    usuarioId: Id,
  ): Promise<{ filaUsada: Id | null; naReserva: boolean } | null> {
    const { deps } = this;
    const alvo = await deps.usuarios.buscar(usuarioId, tx);
    if (!alvo) return null;
    if (lead.filaId) {
      const fila = await deps.repo.buscarFila(lead.filaId, tx);
      if (fila && !fila.reserva && filaAtendeDestino(fila, lead) && deps.usuarios.podeAtender(alvo, fila.contas)) {
        const membros = await deps.repo.listarMembros(fila.id, tx);
        if (membros.some((m) => m.usuarioId === usuarioId)) return { filaUsada: fila.id, naReserva: false };
      }
    }
    if (deps.usuarios.ehCeoAtivo(alvo)) {
      const reserva = await deps.repo.buscarFilaReserva(tx);
      return { filaUsada: reserva?.id ?? null, naReserva: true };
    }
    return null;
  }
}

/** Audita a troca de responsável e registra o `LeadAtribuido` (histórico preservado). */
export async function registrarRedistribuicao<U extends { id: Id }>(
  deps: DependenciasAtendimento<U>,
  tx: Transacao,
  r: {
    lead: Lead;
    novoResponsavelId: Id;
    filaUsada: Id | null;
    naReserva: boolean;
    motivo: Exclude<MotivoAtribuicao, "ATRIBUICAO_INICIAL">;
    ator: AtorAtendimento | "sistema";
    requestId: string;
  },
): Promise<void> {
  await auditar(deps.auditoria, tx, r.ator, ACOES.leadRedistribuido, { tipo: "lead", id: r.lead.id }, r.requestId, {
    responsavelAnteriorId: r.lead.responsavelId ?? "nenhum",
    responsavelId: r.novoResponsavelId,
    filaUsada: r.filaUsada ?? "nenhuma",
    naReserva: String(r.naReserva),
    motivo: r.motivo,
  });
  await deps.trabalho.registrarMovimento(
    tx,
    novoMovimento(
      {
        leadId: r.lead.id,
        tipo: "REDISTRIBUICAO",
        atorId: r.ator === "sistema" ? null : r.ator.id,
        responsavelId: r.novoResponsavelId,
        responsavelAnteriorId: r.lead.responsavelId,
        filaId: r.filaUsada,
        naReserva: r.naReserva,
        motivo: r.motivo,
      },
      deps.relogio,
    ),
  );
  // Sem fila usada (reserva inexistente) o evento ainda leva a fila de origem, para o aviso ter contexto.
  const filaUsada = r.filaUsada ?? r.lead.filaId;
  if (!filaUsada) return;
  await deps.outbox.registrar(
    tx,
    eventoLeadAtribuido(
      {
        leadId: r.lead.id,
        responsavelId: r.novoResponsavelId,
        filaUsada,
        jornada: r.lead.jornada,
        contaId: r.lead.contaId,
        motivo: r.motivo,
        responsavelAnteriorId: r.lead.responsavelId,
        atorId: r.ator === "sistema" ? null : r.ator.id,
      },
      deps,
    ),
  );
}
