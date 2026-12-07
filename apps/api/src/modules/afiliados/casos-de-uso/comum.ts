import { conflito, falha, novoId, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import type { AvaliacaoDoLead, EstadoAvaliacao } from "../dominio/avaliacao.js";
import type { AtorAfiliados, AuditoriaAfiliados, DependenciasAfiliados, LeadParaAvaliacao } from "./portas.js";

export const naoEncontrado = (mensagem: string) => falha("NAO_ENCONTRADO", mensagem);

/**
 * Registra a escrita na auditoria, na mesma transação. Metadados só com ids, enums e booleanos
 * (nunca observação, anotação, nome ou contato).
 */
export async function auditar(
  deps: Pick<DependenciasAfiliados, "auditoria">,
  tx: Transacao,
  ator: AtorAfiliados | "sistema",
  acao: string,
  alvo: { tipo: string; id: Id },
  requestId: string,
  metadados?: Record<string, string>,
): Promise<void> {
  const porta: AuditoriaAfiliados = deps.auditoria;
  await porta.registrar(tx, {
    atorId: ator === "sistema" ? "sistema" : ator.id,
    acao,
    alvoTipo: alvo.tipo,
    alvoId: alvo.id,
    requestId,
    ...(metadados ? { metadados } : {}),
  });
}

/**
 * Confere quem age e o lead: exige `afiliados.avaliar`; lead fora do alcance responde
 * `NAO_ENCONTRADO` (pela leitura do `atendimento`); lead de outra jornada nunca é avaliado.
 */
export async function exigirAfiliadoAvaliavel(
  deps: Pick<DependenciasAfiliados, "autorizacao" | "leitor">,
  ator: AtorAfiliados,
  leadId: Id,
): Promise<Resultado<LeadParaAvaliacao>> {
  const permitido = deps.autorizacao.exigirAvaliar(ator);
  if (!permitido.ok) return permitido;
  const lido = await deps.leitor.lerLead(ator, leadId);
  if (!lido.ok) return lido;
  if (lido.valor.jornada !== "AFILIADO") {
    return conflito("AVALIACAO_SO_PARA_AFILIADO", "A avaliação é só para leads de afiliado.");
  }
  return lido;
}

/** Grava a mudança de estado e a transição no histórico (quem, quando, de onde, para onde). */
export async function mudarEstado(
  deps: Pick<DependenciasAfiliados, "repo">,
  tx: Transacao,
  avaliacao: AvaliacaoDoLead,
  para: EstadoAvaliacao,
  ator: AtorAfiliados,
  agora: Date,
): Promise<AvaliacaoDoLead> {
  const nova: AvaliacaoDoLead = { ...avaliacao, estado: para, atualizadoEm: agora };
  await deps.repo.atualizarAvaliacao(tx, nova);
  await deps.repo.registrarTransicao(tx, {
    id: novoId(),
    avaliacaoId: avaliacao.id,
    de: avaliacao.estado,
    para,
    atorId: ator.id,
    ocorridoEm: agora,
  });
  return nova;
}
