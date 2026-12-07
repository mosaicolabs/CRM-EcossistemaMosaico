import { conflito, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { transicaoPermitida } from "../dominio/avaliacao.js";
import { estadoReabre, validarMotivoReabertura } from "../dominio/decisao.js";
import { resumirAvaliacao, type AvaliacaoResumo } from "./avaliacao.js";
import { auditar, exigirAfiliadoAvaliavel, mudarEstado, naoEncontrado } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados } from "./portas.js";

/**
 * Volta de uma avaliação para `EM_AVALIACAO` (plano 005, D2 e D15):
 * - `reabrir`: aprovado (antes da liberação) ou recusado, com motivo obrigatório, gravado como
 *   decisão `REABRIR` e auditado (a auditoria leva só ids e estados, nunca o motivo);
 * - `retomar`: depois de pedir complemento, quando ele chega. Sem motivo; a transição fica no
 *   histórico e na auditoria.
 * Um reenvio do formulário nunca reabre sozinho (P5).
 */
export class Reaberturas {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /** `Afiliados.reabrir(ator, leadId, motivo)`, com o `requestId` da auditoria. */
  async reabrir(ator: AtorAfiliados, leadId: Id, motivo: string, requestId: string): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const lido = await exigirAfiliadoAvaliavel(deps, ator, leadId);
    if (!lido.ok) return lido;
    const valido = validarMotivoReabertura(motivo);
    if (!valido.ok) return valido;

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (!estadoReabre(avaliacao.estado) || !transicaoPermitida(avaliacao.estado, "EM_AVALIACAO")) {
        return conflito("AVALIACAO_NAO_REABRE", "Só uma avaliação aprovada ou recusada pode ser reaberta.");
      }
      const agora = deps.relogio.agora();
      const de = avaliacao.estado;
      const atual = await mudarEstado(deps, tx, avaliacao, "EM_AVALIACAO", ator, agora);
      const decisaoId = novoId();
      await deps.repo.inserirDecisao(tx, {
        id: decisaoId,
        avaliacaoId: avaliacao.id,
        tipo: "REABRIR",
        motivo: valido.valor,
        contaIds: [],
        atorId: ator.id,
        decididaEm: agora,
      });
      await auditar(deps, tx, ator, "avaliacao_reaberta", { tipo: "avaliacao", id: avaliacao.id }, requestId, {
        decisaoId,
        de,
        para: "EM_AVALIACAO",
      });
      return ok(await resumirAvaliacao(deps.repo, atual, tx));
    });
  }

  /** Volta de `COMPLEMENTO_PEDIDO` para `EM_AVALIACAO`. */
  async retomar(ator: AtorAfiliados, leadId: Id, requestId: string): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const lido = await exigirAfiliadoAvaliavel(deps, ator, leadId);
    if (!lido.ok) return lido;

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (avaliacao.estado !== "COMPLEMENTO_PEDIDO") {
        return conflito("AVALIACAO_SEM_COMPLEMENTO", "A avaliação não está aguardando complemento.");
      }
      const atual = await mudarEstado(deps, tx, avaliacao, "EM_AVALIACAO", ator, deps.relogio.agora());
      await auditar(deps, tx, ator, "avaliacao_retomada", { tipo: "avaliacao", id: avaliacao.id }, requestId, {
        de: "COMPLEMENTO_PEDIDO",
        para: "EM_AVALIACAO",
      });
      return ok(await resumirAvaliacao(deps.repo, atual, tx));
    });
  }
}
