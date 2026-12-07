import { ok, type Resultado } from "@mosaico-crm/kernel";
import type { AtorAfiliados, ContaParceiraDeParceiro, DependenciasAfiliados } from "./portas.js";

/**
 * Contas de parceiro para o direcionamento (plano 005, Tarefa E, decisão 2). Quem avalia
 * (`afiliados.avaliar`) lista as contas PARCEIRO com nome e frente; a leitura é a pública do
 * `catalogo`. A sugestão pela frente é da tela: a lista não marca nada.
 */
export class ContasParaDirecionar {
  constructor(private readonly deps: DependenciasAfiliados) {}

  async listar(ator: AtorAfiliados): Promise<Resultado<ContaParceiraDeParceiro[]>> {
    const permitido = this.deps.autorizacao.exigirAvaliar(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.contas.listarParceiras());
  }
}
