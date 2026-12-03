import type { Transacao } from "@mosaico-crm/kernel";
import type { ResolverChave } from "../../catalogo/index.js";
import type { ChaveDaCaptacao, ChavesDeFormulario } from "../casos-de-uso/portas.js";

/**
 * Chave do formulário pelo `catalogo` (`ResolverChave`, na transação da captação). CHAVE_INVALIDA
 * e CHAVE_INATIVA viram o mesmo `null`: a porta pública responde igual aos dois.
 */
export class ChavesPorCatalogo implements ChavesDeFormulario {
  constructor(private readonly resolverChave: Pick<ResolverChave, "executar">) {}

  async resolver(valor: string, tx: Transacao): Promise<ChaveDaCaptacao | null> {
    const r = await this.resolverChave.executar(valor, tx);
    return r.ok ? r.valor : null;
  }
}
