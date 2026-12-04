import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import type { Aviso } from "../dominio/aviso.js";
import type { PaginaDeAvisos, RepositorioAvisos } from "./portas.js";
import type { Relogio } from "@mosaico-crm/kernel";

/**
 * Os avisos de quem chama (REST). Sempre filtrados pelo próprio usuário no servidor: o id de um
 * aviso alheio responde `NAO_ENCONTRADO`, igual a um id inexistente.
 */
export class Avisos {
  constructor(private readonly deps: { avisos: RepositorioAvisos; relogio: Relogio }) {}

  listar(usuarioId: Id, opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean }): Promise<PaginaDeAvisos> {
    return this.deps.avisos.listar(usuarioId, opcoes);
  }

  async marcarLido(usuarioId: Id, avisoId: Id): Promise<Resultado<Aviso>> {
    const aviso = await this.deps.avisos.marcarLido(usuarioId, avisoId, this.deps.relogio.agora());
    return aviso ? ok(aviso) : falha("NAO_ENCONTRADO", "Aviso não encontrado.");
  }
}
