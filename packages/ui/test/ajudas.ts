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

/** Lê todos os tokens `--nome: #HEX;` do tokens.css (só valores hexadecimais). */
export function lerTokensHex(): Map<string, string> {
  const css = lerArquivo(resolve(raizDoPacote, "src/estilos/tokens.css"));
  const tokens = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens.set(m[1] as string, (m[2] as string).toUpperCase());
  }
  return tokens;
}
