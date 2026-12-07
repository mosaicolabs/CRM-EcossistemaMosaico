import { conflito, novoId, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { estadoMarcavel } from "../dominio/avaliacao.js";
import { validarEntrevista } from "../dominio/decisao.js";
import { resumirAvaliacao, type AvaliacaoResumo } from "./avaliacao.js";
import { auditar, exigirAfiliadoAvaliavel, naoEncontrado } from "./comum.js";
import type { AtorAfiliados, DependenciasAfiliados } from "./portas.js";

/**
 * Entrevista do afiliado (plano 005, D10): data, quem entrevistou e anotações em texto livre. Sem
 * agenda nem convite. As anotações ficam só na tabela do módulo; a auditoria leva só ids.
 */
export class Entrevistas {
  constructor(private readonly deps: DependenciasAfiliados) {}

  /** `Afiliados.registrarEntrevista(ator, leadId, { realizadaEm, anotacoes })`, com o `requestId` da auditoria. */
  async registrar(
    ator: AtorAfiliados,
    leadId: Id,
    dados: { realizadaEm: Date; anotacoes: string },
    requestId: string,
  ): Promise<Resultado<AvaliacaoResumo>> {
    const { deps } = this;
    const lido = await exigirAfiliadoAvaliavel(deps, ator, leadId);
    if (!lido.ok) return lido;
    const agora = deps.relogio.agora();
    const valida = validarEntrevista(dados, agora);
    if (!valida.ok) return valida;

    return deps.uow.executar(async (tx: Transacao) => {
      const avaliacao = await deps.repo.travarAvaliacaoPorLead(tx, leadId);
      if (!avaliacao) return naoEncontrado("Avaliação não aberta.");
      if (!estadoMarcavel(avaliacao.estado)) return conflito("AVALIACAO_ENCERRADA", "A avaliação já foi encerrada.");
      const entrevistaId = novoId();
      await deps.repo.inserirEntrevista(tx, {
        id: entrevistaId,
        avaliacaoId: avaliacao.id,
        realizadaEm: valida.valor.realizadaEm,
        entrevistadorId: ator.id,
        anotacoes: valida.valor.anotacoes,
        registradaEm: agora,
      });
      await auditar(deps, tx, ator, "entrevista_registrada", { tipo: "avaliacao", id: avaliacao.id }, requestId, {
        entrevistaId,
      });
      return ok(await resumirAvaliacao(deps.repo, avaliacao, tx));
    });
  }
}
