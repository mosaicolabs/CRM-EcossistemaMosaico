import { falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import type { Lead } from "../dominio/lead.js";
import { leadVisivel, type Visibilidade } from "../dominio/visibilidade.js";
import type { AtorAtendimento, AutorizacaoAtendimento, DependenciasAtendimento } from "./portas.js";

/**
 * Quem pode mexer no lead (mover etapa, notas, concluir tarefa) entre os que o enxergam: o CEO
 * ativo; o gestor do lead (gestor de afiliados em lead AFILIADO, gestor de parceiro nas contas
 * dele); ou o responsável pelo lead, se ele trabalha leads daquela conta. Quem enxerga o lead mas
 * não pode mexer recebe `SEM_PERMISSAO`; quem não enxerga recebe `NAO_ENCONTRADO` (ver `acessoAoLead`).
 */
export function podeMexerNoLead(autorizacao: AutorizacaoAtendimento, ator: AtorAtendimento, lead: Lead): boolean {
  if (autorizacao.ehCeoAtivo(ator)) return true;
  if (autorizacao.podeRedistribuir(ator, lead)) return true;
  return lead.responsavelId === ator.id && autorizacao.podeTrabalharLeadsDaConta(ator, lead.contaId);
}

/**
 * `visibilidadeDe(ator)`: a regra única de visibilidade de leads no servidor (T1.6), usada pela
 * fila, ficha, linha do tempo, notas, mover etapa, concluir tarefa e redistribuir. O escopo vem do
 * `acesso`; para o atendente, as filas da carteira vêm do banco, na transação de quem chama.
 * Sem escopo (inclusive gestor de parceiro sem conta, regra de falha fechada da Fase 0):
 * `SEM_PERMISSAO`.
 */
export async function visibilidadeDe<U extends { id: Id }>(
  deps: Pick<DependenciasAtendimento<U>, "autorizacao" | "repo">,
  ator: AtorAtendimento,
  tx?: Transacao,
): Promise<Resultado<Visibilidade>> {
  const escopo = deps.autorizacao.escopoDeLeads(ator);
  switch (escopo.tipo) {
    case "NENHUM":
      return falha("SEM_PERMISSAO", "Sem permissão para ver leads.");
    case "FILAS":
      return ok({ tipo: "FILAS", filaIds: await deps.repo.filasDoMembro(ator.id, tx), usuarioId: ator.id });
    default:
      return ok(escopo);
  }
}

export const leadNaoEncontrado = () => falha("NAO_ENCONTRADO", "Lead não encontrado.");

/**
 * Acesso do ator a um lead já lido: `NAO_ENCONTRADO` se não existe ou está fora da visibilidade
 * (nunca revela que existe); `SEM_PERMISSAO` se o ator não tem escopo nenhum, ou (com
 * `paraEscrever`) se enxerga mas não pode mexer.
 */
export async function acessoAoLead<U extends { id: Id }>(
  deps: Pick<DependenciasAtendimento<U>, "autorizacao" | "repo">,
  ator: AtorAtendimento,
  lead: Lead | null,
  opcoes: { paraEscrever: boolean; tx?: Transacao },
): Promise<Resultado<Visibilidade>> {
  const vis = await visibilidadeDe(deps, ator, opcoes.tx);
  if (!vis.ok) return vis;
  if (!lead || !leadVisivel(vis.valor, lead)) return leadNaoEncontrado();
  if (opcoes.paraEscrever && !podeMexerNoLead(deps.autorizacao, ator, lead)) {
    return falha("SEM_PERMISSAO", "Sem permissão para mexer neste lead.");
  }
  return vis;
}
