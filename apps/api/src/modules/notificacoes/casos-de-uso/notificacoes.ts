import type { Id } from "@mosaico-crm/kernel";
import { novoAviso, type CanalAviso, type TipoAviso } from "../dominio/aviso.js";
import type { MensagemTempoReal } from "../dominio/tempo-real.js";
import { codigoDoErro, type DependenciasNotificacoes } from "./portas.js";

/** Destino de um aviso: o canal e os usuários candidatos (filtrados pela visibilidade do lead). */
export interface DestinoAviso {
  canal: CanalAviso;
  usuarioIds: readonly Id[];
}

/** Dados do modelo: o lead do aviso e o evento do outbox que o gerou (idempotência). */
export interface DadosAviso {
  leadId: Id;
  eventoId: Id;
}

/**
 * `Notificacoes.enviar(destino, modelo, dados)` (T1.8), canal `CRM`:
 * 1. filtra os candidatos pela visibilidade do lead (nunca avisa quem não enxerga o lead);
 * 2. grava um aviso por usuário (o par evento+usuário é único: repetir a entrega não duplica);
 * 3. publica `{tipo: "aviso", id}` no tempo real de cada um.
 *
 * Uma falha na gravação lança (o outbox tenta de novo). Uma falha no tempo real só vai para o
 * log (ids e código): o aviso já está gravado e o cliente o encontra ao consultar.
 */
export class Notificacoes {
  constructor(private readonly deps: DependenciasNotificacoes) {}

  async enviar(destino: DestinoAviso, modelo: TipoAviso, dados: DadosAviso): Promise<{ avisados: Id[] }> {
    const { alcance, avisos, relogio } = this.deps;
    const candidatos = [...new Set(destino.usuarioIds)];
    if (candidatos.length === 0) return { avisados: [] };
    const visiveis = await alcance.quemEnxerga(dados.leadId, candidatos);
    if (visiveis.length === 0) return { avisados: [] };
    await avisos.gravar(
      visiveis.map((usuarioId) => novoAviso({ usuarioId, tipo: modelo, leadId: dados.leadId, eventoId: dados.eventoId }, relogio)),
    );
    const gravados = await avisos.doEvento(dados.eventoId, visiveis);
    for (const aviso of gravados) await this.publicar(aviso.usuarioId, { tipo: "aviso", id: aviso.id });
    return { avisados: gravados.map((a) => a.usuarioId) };
  }

  /** Fecha as conexões em tempo real do usuário (desativado). Falha só vai para o log. */
  async desconectar(usuarioId: Id): Promise<void> {
    await this.publicar(usuarioId, { tipo: "desconectar", id: usuarioId });
  }

  private async publicar(usuarioId: Id, mensagem: MensagemTempoReal): Promise<void> {
    try {
      await this.deps.tempoReal.publicar(usuarioId, mensagem);
    } catch (erro) {
      this.deps.registro?.warn({ usuarioId, tipo: mensagem.tipo, codigo: codigoDoErro(erro) }, "falha ao publicar no tempo real");
    }
  }
}
