import { falha, type Id, type Transacao } from "@mosaico-crm/kernel";
import type { AtorAfiliados, AuditoriaAfiliados, DependenciasAfiliados } from "./portas.js";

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
