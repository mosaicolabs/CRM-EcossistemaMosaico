import { falha, ok, type Id, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import type { VerificadorDeContas } from "./portas.js";

/**
 * Regra única da carteira do gestor de parceiro, usada por quem a grava (convite, troca de perfil
 * e alteração de contas): cada conta precisa existir e ser de PARCEIRO. Carteira vazia é válida.
 */
export async function validarCarteira(
  contas: VerificadorDeContas,
  ids: readonly Id[],
  tx: Transacao,
): Promise<Resultado<null>> {
  if (ids.length === 0) return ok(null);
  const situacao = await contas.conferirCarteira(ids, tx);
  if (situacao === "INEXISTENTE") return falha("VALIDACAO", "Conta não encontrada.", { campo: "contas" });
  if (situacao === "NAO_PARCEIRA") {
    return falha("VALIDACAO", "A carteira do gestor de parceiro só aceita contas de parceiro.", { campo: "contas" });
  }
  return ok(null);
}
