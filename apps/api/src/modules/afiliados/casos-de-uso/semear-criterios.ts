import { novoId, ok, type Resultado } from "@mosaico-crm/kernel";
import { CRITERIOS_EXEMPLO_FICTICIO, criarCriterio } from "../dominio/criterio.js";
import type { DependenciasAfiliados } from "./portas.js";

/**
 * Seed dos critérios: só grava os EXEMPLO FICTÍCIO, desligados, quando NÃO há nenhum critério. Uma
 * vez existindo critério (real ou exemplo), não mexe em nada. O advisory lock serializa duas
 * execuções simultâneas.
 */
export class SemearCriterios {
  constructor(private readonly deps: Pick<DependenciasAfiliados, "uow" | "repo" | "relogio">) {}

  async executar(): Promise<Resultado<{ criados: number }>> {
    const { deps } = this;
    return deps.uow.executar(async (tx) => {
      await deps.repo.travarSeed(tx);
      if ((await deps.repo.contarCriterios(tx)) > 0) return ok({ criados: 0 });
      let criados = 0;
      for (const exemplo of CRITERIOS_EXEMPLO_FICTICIO) {
        const criterio = criarCriterio(
          { nome: exemplo.nome, descricao: exemplo.descricao, ordem: exemplo.ordem, ativo: false },
          novoId(),
          deps.relogio,
        );
        if (!criterio.ok) return criterio;
        await deps.repo.salvarCriterio(tx, criterio.valor);
        criados += 1;
      }
      return ok({ criados });
    });
  }
}
