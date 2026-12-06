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

function lerTokensCssSemComentarios(): string {
  return lerArquivo(resolve(raizDoPacote, "src/estilos/tokens.css")).replace(/\/\*[\s\S]*?\*\//g, "");
}

const ehNomeDeCor = (nome: string): boolean => /^--cor-/i.test(nome) || nome.toLowerCase() === "--anel-foco";

/** Contagem independente: toda `--nome:` de cor, venha o valor como vier (aceita `;` ou `}` como fim). */
export function contarDeclaracoesDeCor(): number {
  const nomes = [...lerTokensCssSemComentarios().matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1] as string);
  return nomes.filter(ehNomeDeCor).length;
}

/** Declarações de cor (`--cor-*` e `--anel-foco`) com o valor cru. Falha se um nome se repetir. */
export function lerDeclaracoesDeCor(): Array<[string, string]> {
  const css = lerTokensCssSemComentarios();
  const lidas = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+?)\s*(?:;|(?=\s*\}))/g)]
    .map((m) => [m[1] as string, m[2] as string] as [string, string])
    .filter(([nome]) => ehNomeDeCor(nome));
  const vistos = new Set<string>();
  for (const [nome] of lidas) {
    if (vistos.has(nome)) throw new Error(`Token ${nome} declarado mais de uma vez em tokens.css`);
    vistos.add(nome);
  }
  return lidas;
}

/** Tokens de cor em `#RRGGBB`, em maiúsculas. */
export function lerTokensHex(): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const [nome, valor] of lerDeclaracoesDeCor()) {
    if (/^#[0-9a-fA-F]{6}$/.test(valor)) tokens.set(nome, valor.toUpperCase());
  }
  return tokens;
}

/** Todas as declarações `--nome: valor` de tokens.css (sem comentários), valor cru. Só o `:root` e o `@theme` entram. */
export function lerTodasAsDeclaracoes(): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const m of lerTokensCssSemComentarios().matchAll(/(--[\w-]+)\s*:\s*([^;}]+?)\s*(?:;|(?=\s*\}))/g)) {
    mapa.set(m[1] as string, m[2] as string);
  }
  return mapa;
}

/** Resolve `var(--x)` em cadeia até `#RRGGBB` (maiúsculo). Lança se o token não existir ou não terminar em hex. */
export function resolverParaHex(nome: string, todas: Map<string, string> = lerTodasAsDeclaracoes()): string {
  let atual = nome;
  for (let i = 0; i < 10; i++) {
    const valor = todas.get(atual);
    if (valor === undefined) throw new Error(`Token ${atual} ausente em tokens.css`);
    const ref = /^var\(\s*(--[\w-]+)\s*\)$/.exec(valor);
    if (ref) {
      atual = ref[1] as string;
      continue;
    }
    if (/^#[0-9a-fA-F]{6}$/.test(valor)) return valor.toUpperCase();
    throw new Error(`Token ${nome} não resolve para #RRGGBB (parou em ${atual}: ${valor})`);
  }
  throw new Error(`Cadeia de var() longa demais a partir de ${nome}`);
}
