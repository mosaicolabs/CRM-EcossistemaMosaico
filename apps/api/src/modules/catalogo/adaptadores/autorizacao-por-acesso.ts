import { falha, type Resultado } from "@mosaico-crm/kernel";
import { PERFIS, exigir, type Usuario } from "../../acesso/index.js";
import type { AtorCatalogo, AutorizacaoCatalogo } from "../casos-de-uso/portas.js";

/** Confere, em tempo de execução, que o ator é um usuário interno resolvido pelo `acesso`. */
function ehUsuario(ator: AtorCatalogo): ator is AtorCatalogo & Usuario {
  const u = ator as Partial<Usuario>;
  return (
    typeof u.perfil === "string" &&
    (PERFIS as readonly string[]).includes(u.perfil) &&
    typeof u.estado === "string" &&
    Array.isArray(u.contasNaCarteira)
  );
}

/**
 * Liga a porta `AutorizacaoCatalogo` ao `Acesso.exigir`: só usuário ATIVO com a capacidade
 * `catalogo.configurar` (hoje, só o CEO). Qualquer outro ator é negado (falha fechada).
 */
export class AutorizacaoCatalogoPorAcesso implements AutorizacaoCatalogo {
  exigirConfigurar(ator: AtorCatalogo): Resultado<void> {
    if (!ehUsuario(ator)) return falha("SEM_PERMISSAO", "Sem permissão para esta ação.");
    return exigir(ator, "catalogo.configurar");
  }
}
