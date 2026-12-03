import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contarDeclaracoesDeCor, lerDeclaracoesDeCor, lerTokensHex, raizDoRepositorio } from "./ajudas";

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function matizESaturacao(hex: string): { matiz: number; saturacao: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { matiz: 0, saturacao: 0 };
  const saturacao = d / (1 - Math.abs(2 * l - 1));
  let matiz: number;
  if (max === r) matiz = ((g - b) / d) % 6;
  else if (max === g) matiz = (b - r) / d + 2;
  else matiz = (r - g) / d + 4;
  matiz = (matiz * 60 + 360) % 360;
  return { matiz, saturacao: saturacao * 100 };
}

/** [texto/elemento, fundo, mínimo exigido]. 4,5 = texto normal; 3 = componente de UI e foco. */
const PARES: ReadonlyArray<readonly [string, string, number]> = [
  ["--cor-texto", "--cor-fundo", 4.5],
  ["--cor-texto", "--cor-superficie", 4.5],
  ["--cor-texto-suave", "--cor-fundo", 4.5],
  ["--cor-texto-suave", "--cor-superficie", 4.5],
  ["--cor-texto-sobre-marca", "--cor-marca", 4.5],
  ["--cor-texto", "--cor-marca-100", 4.5],
  ["--cor-texto-sobre-marca", "--cor-marca-apoio", 4.5],
  ["--cor-texto-suave", "--cor-marca-50", 4.5],
  ["--cor-branco", "--cor-erro", 4.5],
  ["--cor-sucesso", "--cor-sucesso-fundo", 4.5],
  ["--cor-aviso", "--cor-aviso-fundo", 4.5],
  ["--cor-erro", "--cor-erro-fundo", 4.5],
  ["--cor-info", "--cor-info-fundo", 4.5],
  ["--anel-foco", "--cor-fundo", 3],
  ["--anel-foco", "--cor-superficie", 3],
  ["--cor-borda", "--cor-fundo", 3],
  ["--cor-borda", "--cor-superficie", 3],
];

function arquivosDeCodigo(pasta: string): string[] {
  let entradas: string[];
  try {
    entradas = readdirSync(pasta);
  } catch {
    return [];
  }
  return entradas.flatMap((nome) => {
    if (nome === "node_modules" || nome === "dist") return [];
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivosDeCodigo(caminho) : [caminho];
  });
}

describe("tokens", () => {
  const tokens = lerTokensHex();

  it("contraste_AA_dos_tokens", () => {
    for (const [a, b, minimo] of PARES) {
      const ca = tokens.get(a);
      const cb = tokens.get(b);
      expect(ca, `token ${a} ausente em tokens.css`).toBeDefined();
      expect(cb, `token ${b} ausente em tokens.css`).toBeDefined();
      const razao = contraste(ca as string, cb as string);
      expect(razao, `${a} (${ca}) sobre ${b} (${cb}) = ${razao.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimo);
    }
  });

  it("tokens_oficiais_da_marca", () => {
    expect(tokens.get("--cor-marca")).toBe("#F25017");
    expect(tokens.get("--cor-marca-apoio")).toBe("#FB8627");
    expect(tokens.get("--cor-branco")).toBe("#FFFFFF");
    expect(tokens.get("--cor-texto-sobre-marca")).toBe("#141414");
    expect(tokens.get("--anel-foco")).toBe("#F25017");
    for (const nome of ["--cor-marca-50", "--cor-marca-100", "--cor-marca-200", "--cor-grafite"]) {
      expect(tokens.has(nome), nome).toBe(true);
    }
  });

  it("nenhuma_cor_proibida", () => {
    const declaracoes = lerDeclaracoesDeCor();
    for (const [nome, valor] of declaracoes) {
      expect(valor, `${nome} precisa ser #RRGGBB para entrar na checagem de matiz`).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
    expect(tokens.size, "toda declaração de cor foi verificada").toBe(declaracoes.length);
    expect(declaracoes.length, "contagem independente de declarações de cor").toBe(contarDeclaracoesDeCor());
    expect(declaracoes.length).toBeGreaterThan(0);
    for (const [nome, hex] of tokens) {
      const { matiz, saturacao } = matizESaturacao(hex);
      const ciano = matiz >= 170 && matiz <= 200;
      const roxo = matiz >= 260 && matiz <= 310;
      expect(saturacao >= 35 && (ciano || roxo), `${nome} ${hex} (matiz ${matiz.toFixed(0)}, sat ${saturacao.toFixed(0)}%)`).toBe(false);
    }
  });

  it("nenhum_gradiente_no_codigo", () => {
    const pastas = [resolve(raizDoRepositorio, "packages/ui/src")];
    for (const app of readdirSync(resolve(raizDoRepositorio, "apps"))) {
      pastas.push(resolve(raizDoRepositorio, "apps", app, "src"));
    }
    const arquivos = pastas.flatMap(arquivosDeCodigo).filter((f) => /\.(css|tsx?|html|svg)$/.test(f));
    expect(arquivos.length).toBeGreaterThan(0);
    for (const arquivo of arquivos) {
      expect(readFileSync(arquivo, "utf8"), arquivo).not.toMatch(/gradient\(/i);
    }
  });
});
