import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { perfilTemCapacidade, type Capacidade } from "../dominio/capacidades.js";
import type { Usuario } from "../dominio/usuario.js";

/**
 * Autorização pura: só um usuário ATIVO age, o perfil precisa ter a capacidade e o
 * GESTOR_PARCEIRO só alcança contas da própria carteira.
 */
export function exigir(
  usuario: Usuario,
  capacidade: Capacidade,
  escopo?: { contaId?: Id },
): Resultado<void> {
  const negado = falha("SEM_PERMISSAO", "Sem permissão para esta ação.");
  if (usuario.estado !== "ATIVO") return negado;
  if (!perfilTemCapacidade(usuario.perfil, capacidade)) return negado;
  if (
    usuario.perfil === "GESTOR_PARCEIRO" &&
    escopo?.contaId !== undefined &&
    !usuario.contasNaCarteira.includes(escopo.contaId)
  ) {
    return negado;
  }
  return ok(undefined);
}
