import type { Id } from "@mosaico-crm/kernel";
import type { Lead } from "./lead.js";
import type { Jornada } from "./tipos.js";

/**
 * Escopo de leads que o perfil do ator alcança (T1.6), decidido pelo `acesso` a partir do banco
 * do CRM (nunca do cliente):
 * - `TUDO`: CEO ativo;
 * - `JORNADA`: gestor de afiliados (leads AFILIADO);
 * - `CONTAS`: gestor de parceiro (contas da carteira dele, D7);
 * - `FILAS`: atendente (filas em cuja carteira ele está, mais os leads de que é responsável);
 * - `NENHUM`: sem perfil ativo que trabalhe leads, ou gestor de parceiro sem conta (falha fechada).
 */
export type EscopoDeLeads =
  | { tipo: "TUDO" }
  | { tipo: "JORNADA"; jornada: Jornada }
  | { tipo: "CONTAS"; contaIds: readonly Id[] }
  | { tipo: "FILAS" }
  | { tipo: "NENHUM" };

/**
 * Visibilidade resolvida (o escopo `FILAS` já com as filas da carteira do atendente). É a mesma
 * regra para a leitura em memória (`leadVisivel`) e para o filtro em SQL dos repositórios.
 */
export type Visibilidade =
  | { tipo: "TUDO" }
  | { tipo: "JORNADA"; jornada: Jornada }
  | { tipo: "CONTAS"; contaIds: readonly Id[] }
  /**
   * Leads das filas da carteira que não estão na reserva (a reserva é do CEO), mais os leads de
   * que o usuário é o responsável (inclusive depois de sair da carteira).
   */
  | { tipo: "FILAS"; filaIds: readonly Id[]; usuarioId: Id };

export function leadVisivel(
  v: Visibilidade,
  lead: Pick<Lead, "jornada" | "contaId" | "filaId" | "naReserva" | "responsavelId">,
): boolean {
  switch (v.tipo) {
    case "TUDO":
      return true;
    case "JORNADA":
      return lead.jornada === v.jornada;
    case "CONTAS":
      return v.contaIds.includes(lead.contaId);
    case "FILAS":
      return (
        lead.responsavelId === v.usuarioId ||
        (lead.filaId !== null && !lead.naReserva && v.filaIds.includes(lead.filaId))
      );
  }
}
