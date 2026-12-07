import { falha, type Resultado } from "@mosaico-crm/kernel";
import { PERFIS, exigir, type Usuario } from "../../acesso/index.js";
import type { AtorAfiliados, AutorizacaoAfiliados } from "../casos-de-uso/portas.js";

/** Confere, em tempo de execução, que o ator é um usuário interno resolvido pelo `acesso`. */
function ehUsuario(ator: AtorAfiliados): ator is AtorAfiliados & Usuario {
  const u = ator as Partial<Usuario>;
  return (
    typeof u.perfil === "string" &&
    (PERFIS as readonly string[]).includes(u.perfil) &&
    typeof u.estado === "string" &&
    Array.isArray(u.contasNaCarteira)
  );
}

/**
 * Liga a porta `AutorizacaoAfiliados` ao `acesso`: só usuário ATIVO com `afiliados.avaliar` (CEO e
 * gestor de afiliados) ou `afiliados.liberar` (só CEO). Qualquer outro ator é negado (falha fechada).
 */
export class AutorizacaoAfiliadosPorAcesso implements AutorizacaoAfiliados {
  exigirAvaliar(ator: AtorAfiliados): Resultado<void> {
    if (!ehUsuario(ator)) return falha("SEM_PERMISSAO", "Sem permissão para esta ação.");
    return exigir(ator, "afiliados.avaliar");
  }

  /** Liberação (Tarefa D): só o CEO tem `afiliados.liberar`. Falha fechada. */
  exigirLiberar(ator: AtorAfiliados): Resultado<void> {
    if (!ehUsuario(ator)) return falha("SEM_PERMISSAO", "Sem permissão para esta ação.");
    return exigir(ator, "afiliados.liberar");
  }
}
