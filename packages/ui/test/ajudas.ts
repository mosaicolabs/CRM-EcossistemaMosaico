import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));

/** Raiz do pacote `packages/ui`. */
export const raizDoPacote = resolve(aqui, "..");
/** Raiz do repositório do CRM. */
export const raizDoRepositorio = resolve(aqui, "../../..");

export function lerArquivo(caminho: string): string {
  return readFileSync(caminho, "utf8");
}

/** Todas as declarações de cor (`--cor-*` e `--anel-foco`), com o valor cru, sem filtrar formato. */
export function lerDeclaracoesDeCor(): Array<[string, string]> {
  const css = lerArquivo(resolve(raizDoPacote, "src/estilos/tokens.css"));
  return [...css.matchAll(/(--(?:cor-[a-z0-9-]+|anel-foco))\s*:\s*([^;]+);/g)].map(
    (m) => [m[1] as string, (m[2] as string).trim()] as [string, string],
  );
}

/** Tokens de cor em `#RRGGBB`, em maiúsculas. */
export function lerTokensHex(): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const [nome, valor] of lerDeclaracoesDeCor()) {
    if (/^#[0-9a-fA-F]{6}$/.test(valor)) tokens.set(nome, valor.toUpperCase());
  }
  return tokens;
}
