import type { Id } from "@mosaico-crm/kernel";
import type { Notificacoes } from "./notificacoes.js";
import type { AlcanceDosLeads } from "./portas.js";

/**
 * Quem recebe cada aviso (T1.8). Os dados chegam do outbox já validados (só ids e enums). Em todos
 * os casos, `Notificacoes.enviar` ainda descarta quem não enxerga o lead.
 */
export class AvisosDeEventos {
  constructor(
    private readonly deps: { notificacoes: Pick<Notificacoes, "enviar" | "desconectar">; alcance: Pick<AlcanceDosLeads, "situacao" | "gestoresDoLead"> },
  ) {}

  /** `LeadAtribuido`: o novo responsável. */
  async leadAtribuido(eventoId: Id, d: { leadId: Id; responsavelId: Id }): Promise<void> {
    await this.deps.notificacoes.enviar({ canal: "CRM", usuarioIds: [d.responsavelId] }, "LEAD_ATRIBUIDO", { leadId: d.leadId, eventoId });
  }

  /** `PrazoEstourado`: o responsável e os gestores do lead (CEO e o gestor da jornada/conta). */
  async prazoEstourado(eventoId: Id, d: { leadId: Id; responsavelId: Id | null; gestorIds: readonly Id[] }): Promise<void> {
    const usuarioIds = [...(d.responsavelId ? [d.responsavelId] : []), ...d.gestorIds];
    await this.deps.notificacoes.enviar({ canal: "CRM", usuarioIds }, "PRAZO_ESTOURADO", { leadId: d.leadId, eventoId });
  }

  /** `LeadNaReserva`: os CEOs e o gestor da jornada/conta (os `gestorIds` do evento) e o dono da reserva. */
  async leadNaReserva(eventoId: Id, d: { leadId: Id; responsavelId: Id | null; gestorIds: readonly Id[] }): Promise<void> {
    const usuarioIds = [...d.gestorIds, ...(d.responsavelId ? [d.responsavelId] : [])];
    await this.deps.notificacoes.enviar({ canal: "CRM", usuarioIds }, "LEAD_NA_RESERVA", { leadId: d.leadId, eventoId });
  }

  /**
   * `LeadRecebido` que virou REENVIO (`novoLead: false`) num lead GANHO/PERDIDO: o contato voltou
   * a procurar, e isso não pode passar em silêncio. Avisa o responsável. Reenvio em lead aberto
   * já aparece na linha do tempo do responsável; lead novo é avisado pelo `LeadAtribuido`.
   */
  async leadRecebido(eventoId: Id, d: { leadId: Id; novoLead: boolean }): Promise<void> {
    if (d.novoLead) return;
    const situacao = await this.deps.alcance.situacao(d.leadId);
    if (!situacao || situacao.estado === "ABERTO" || !situacao.responsavelId) return;
    await this.deps.notificacoes.enviar({ canal: "CRM", usuarioIds: [situacao.responsavelId] }, "LEAD_REENVIADO", {
      leadId: d.leadId,
      eventoId,
    });
  }

  /**
   * `AfiliadoAprovado` (plano 005, D12): "aprovado, aguardando liberação" para o CEO e os gestores
   * de afiliados ativos, só no canal `CRM`. Nada sai por e-mail ou WhatsApp.
   */
  async afiliadoAprovado(eventoId: Id, d: { leadId: Id }): Promise<void> {
    const usuarioIds = await this.deps.alcance.gestoresDoLead(d.leadId);
    await this.deps.notificacoes.enviar({ canal: "CRM", usuarioIds }, "AFILIADO_APROVADO", { leadId: d.leadId, eventoId });
  }

  /** `UsuarioDesativado`: fecha as conexões em tempo real do usuário. */
  async usuarioDesativado(d: { usuarioId: Id }): Promise<void> {
    await this.deps.notificacoes.desconectar(d.usuarioId);
  }
}
