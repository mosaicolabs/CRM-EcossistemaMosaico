import type { ContasParaPortal, RepositorioContasPortal } from "../../acesso/index.js";
import type { Id } from "@mosaico-crm/kernel";
import type { ContaPortalAtiva, ContasPortalAtivas } from "../casos-de-uso/portas-parceiro.js";
import type { NivelAviso } from "../dominio/corte-por-nivel.js";

/**
 * Quem recebe os avisos ao parceiro: a conta de portal, lida pela API pública do `acesso`, e o
 * nível atual, pela porta `ContasParaPortal` (que o `catalogo` responde). Só leitura. Só devolve
 * conta ATIVA de conta PARCEIRO com nível definido; bloqueada, convidada ou sem conta de portal = `null`.
 */
export class ContasPortalAtivasPorAcesso implements ContasPortalAtivas {
  constructor(
    private readonly deps: {
      contasPortal: Pick<RepositorioContasPortal, "buscarPorContaId">;
      contas: Pick<ContasParaPortal, "buscar">;
    },
  ) {}

  async daConta(contaId: Id): Promise<ContaPortalAtiva | null> {
    const conta = await this.deps.contasPortal.buscarPorContaId(contaId);
    if (!conta || conta.estado !== "ATIVA") return null;
    const doCatalogo = await this.deps.contas.buscar(contaId);
    if (!doCatalogo || doCatalogo.tipo !== "PARCEIRO" || doCatalogo.nivelPortal === null) return null;
    return { contaPortalId: conta.id, email: conta.email, nivel: doCatalogo.nivelPortal as NivelAviso };
  }
}
