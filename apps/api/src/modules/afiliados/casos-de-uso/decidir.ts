import { conflito, criarEvento, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { transicaoPermitida } from "../dominio/avaliacao.js";
import { destinoDaDecisao, validarDecisao, type Decisao } from "../dominio/decisao.js";
import { AFILIADO_APROVADO, type DadosAfiliadoAprovado } from "../dominio/eventos.js";
import { resumirAvaliacao, type AvaliacaoResumo } from "./avaliacao.js";
import { auditar, exigirAfiliadoAvaliavel, mudarEstado, naoEncontrado } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados } from "./portas.js";

/**
 * Decisão da avaliação (plano 005, T2.3): aprovar com uma ou mais contas de parceiro (direcionamento,
 * D11), recusar com motivo ou pedir complemento. Só a partir de `EM_AVALIACAO`.
 *
 * Concorrência (Review Focus 2): a linha da avaliação é travada (`SELECT … FOR UPDATE`) na
 * transação. Dois pedidos ao mesmo tempo resultam numa só transição; o outro, ao ganhar a trava, já
 * vê o estado novo e recebe `CONFLITO` com `AVALIACAO_JA_DECIDIDA`. O `AfiliadoAprovado` vai pelo
 * outbox na MESMA transação, então sai uma vez só.
 *
 * A decisão não move a etapa do funil (D3/P1): a ficha sugere e a pessoa confirma pelo fluxo do
 * `atendimento`. O motivo é texto livre: fica só na tabela do módulo (nunca em log, evento ou
 * auditoria).
 */
export class Decisoes {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /** `Afiliados.decidir(leadId, decisao, frentes, motivo?, ator)`, com o `requestId` da auditoria. */
  async decidir(
    leadId: Id,
    decisao: Decisao,
    frentes: readonly Id[],
    motivo: string | null | undefined,
    ator: AtorAfiliados,
    requestId: string,
  ): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const lido = await exigirAfiliadoAvaliavel(deps, ator, leadId);
    if (!lido.ok) return lido;
    const valida = validarDecisao(decisao, frentes, motivo);
    if (!valida.ok) return valida;
    const { frentes: contaIds, motivo: motivoLimpo } = valida.valor;

    if (contaIds.length > 0) {
      const parceiras = new Set(await deps.contas.parceirasAtivas(contaIds));
      if (!contaIds.every((id) => parceiras.has(id))) {
        return conflito("FRENTE_NAO_E_PARCEIRO", "Escolha só contas de parceiro.");
      }
    }

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      const para = destinoDaDecisao(decisao);
      if (avaliacao.estado !== "EM_AVALIACAO" || !transicaoPermitida(avaliacao.estado, para)) {
        return conflito("AVALIACAO_JA_DECIDIDA", "A avaliação já recebeu uma decisão.");
      }
      const agora = deps.relogio.agora();
      const de = avaliacao.estado;
      const atual = await mudarEstado(deps, tx, avaliacao, para, ator, agora);
      const decisaoId = novoId();
      await deps.repo.inserirDecisao(tx, {
        id: decisaoId,
        avaliacaoId: avaliacao.id,
        tipo: decisao,
        motivo: motivoLimpo,
        contaIds,
        atorId: ator.id,
        decididaEm: agora,
      });
      await auditar(deps, tx, ator, "avaliacao_decidida", { tipo: "avaliacao", id: avaliacao.id }, requestId, {
        decisaoId,
        decisao,
        de,
        para,
        contas: String(contaIds.length),
      });
      if (decisao === "APROVAR") {
        const dados: DadosAfiliadoAprovado = { avaliacaoId: avaliacao.id, leadId, contaIds: [...contaIds] };
        await deps.outbox.registrar(tx, criarEvento(AFILIADO_APROVADO, dados, deps.relogio));
      }
      return ok(await resumirAvaliacao(deps.repo, atual, tx));
    });
  }
}
