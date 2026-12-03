import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { perfilTemCapacidade, type Capacidade } from "../dominio/capacidades.js";
import type { Usuario } from "../dominio/usuario.js";

/**
 * Autorização pura: só um usuário ATIVO age, o perfil precisa ter a capacidade e o
 * GESTOR_PARCEIRO só alcança contas da própria carteira (e precisa informar a conta).
 */
export function exigir(
  usuario: Usuario,
  capacidade: Capacidade,
  escopo?: { contaId?: Id },
): Resultado<void> {
  const negado = falha("SEM_PERMISSAO", "Sem permissão para esta ação.");
  if (usuario.estado !== "ATIVO") return negado;
  if (!perfilTemCapacidade(usuario.perfil, capacidade)) return negado;
  // Perfil com carteira falha fechado: sem `contaId` informado, não há escopo a conferir.
  if (usuario.perfil === "GESTOR_PARCEIRO") {
    const contaId = escopo?.contaId;
    if (contaId === undefined || !usuario.contasNaCarteira.includes(contaId)) return negado;
  }
  return ok(undefined);
}
