import { ok, type Resultado } from "@mosaico-crm/kernel";
import type { Usuario } from "../dominio/usuario.js";
import { exigir } from "./exigir.js";
import type { DependenciasAcesso } from "./portas.js";

export interface EntradaListarUsuarios {
  limite: number;
  deslocamento: number;
}

/** Lista os usuários internos; só quem gerencia usuários. */
export class ListarUsuarios {
  constructor(private readonly deps: DependenciasAcesso) {}

  async executar(
    ator: Usuario,
    entrada: EntradaListarUsuarios,
  ): Promise<Resultado<{ itens: Usuario[]; total: number }>> {
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return permitido;
    return ok(await this.deps.usuarios.listar(entrada));
  }
}
