import { falha, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";
import type { AvisoPortal } from "../dominio/aviso-portal.js";
import type { PaginaDeAvisosPortal, RepositorioAvisosPortal } from "./portas-parceiro.js";

/**
 * Avisos da conta de portal (REST). Sempre filtrados pela conta da sessão: aviso de outra conta
 * responde `NAO_ENCONTRADO`, igual a um id inexistente.
 */
export class AvisosDoPortal {
  constructor(private readonly deps: { avisosPortal: RepositorioAvisosPortal; relogio: Relogio }) {}

  listar(
    contaPortalId: Id,
    opcoes: { limite: number; deslocamento: number; soNaoLidos: boolean },
  ): Promise<PaginaDeAvisosPortal> {
    return this.deps.avisosPortal.listar(contaPortalId, opcoes);
  }

  async marcarLido(contaPortalId: Id, avisoId: Id): Promise<Resultado<AvisoPortal>> {
    const aviso = await this.deps.avisosPortal.marcarLido(contaPortalId, avisoId, this.deps.relogio.agora());
    return aviso ? ok(aviso) : falha("NAO_ENCONTRADO", "Aviso não encontrado.");
  }
}
