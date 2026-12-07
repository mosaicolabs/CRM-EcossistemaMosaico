import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contarDeclaracoesDeCor, lerDeclaracoesDeCor, lerTodasAsDeclaracoes, lerTokensHex, raizDoRepositorio, resolverParaHex } from "./ajudas";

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

/** Pares das variáveis shadcn (texto, fundo, mínimo), resolvidos pelas var() até os tokens Mosaico. */
const PARES_SHADCN: ReadonlyArray<readonly [string, string, number]> = [
  ["--foreground", "--background", 4.5],
  ["--card-foreground", "--card", 4.5],
  ["--popover-foreground", "--popover", 4.5],
  ["--primary-foreground", "--primary", 4.5],
  ["--secondary-foreground", "--secondary", 4.5],
  ["--muted-foreground", "--muted", 4.5],
  ["--muted-foreground", "--background", 4.5],
  ["--accent-foreground", "--accent", 4.5],
  ["--destructive-foreground", "--destructive", 4.5],
  ["--sidebar-foreground", "--sidebar", 4.5],
  ["--sidebar-primary-foreground", "--sidebar-primary", 4.5],
  ["--sidebar-accent-foreground", "--sidebar-accent", 4.5],
  ["--ring", "--background", 3],
  ["--input", "--background", 3],
  ["--input", "--card", 3],
  ["--sidebar-ring", "--sidebar", 3],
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

  it("tokens_shadcn_apontam_para_a_marca", () => {
    const todas = lerTodasAsDeclaracoes();
    expect(resolverParaHex("--primary", todas)).toBe("#F25017");
    expect(resolverParaHex("--ring", todas)).toBe("#F25017");
    expect(resolverParaHex("--primary-foreground", todas)).toBe("#141414");
    expect(resolverParaHex("--accent", todas)).toBe("#FEF1EC");
    expect(resolverParaHex("--destructive", todas)).toBe("#B3261E");
    expect(resolverParaHex("--border", todas)).toBe("#E4E4E0");
    expect(resolverParaHex("--input", todas)).toBe("#858585");
    expect(resolverParaHex("--chart-1", todas)).toBe("#F25017");
    expect(resolverParaHex("--chart-2", todas)).toBe("#FB8627");
    expect(todas.get("--radius")).toBe("0.5rem");

    // Fonte única: toda variável shadcn aponta por var() para um token Mosaico, nunca repete o hex.
    const shadcn = ["background", "foreground", "card", "card-foreground", "popover", "popover-foreground", "primary", "primary-foreground", "secondary", "secondary-foreground", "muted", "muted-foreground", "accent", "accent-foreground", "destructive", "destructive-foreground", "border", "input", "ring", "sidebar", "sidebar-foreground", "sidebar-primary", "sidebar-primary-foreground", "sidebar-accent", "sidebar-accent-foreground", "sidebar-border", "sidebar-ring", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];
    for (const nome of shadcn) {
      const valor = todas.get(`--${nome}`);
      expect(valor, `--${nome} ausente em tokens.css`).toBeDefined();
      expect(valor, `--${nome} deve apontar para um token Mosaico`).toMatch(/^var\(--(cor-|anel-)[\w-]+\)$/);
      expect(valor, `--${nome}`).not.toMatch(/gradient/i);
    }

    // Fontes: Geist (sans) e Geist Mono, declaradas em fontes.css (não em tokens.css, que fica sem nome de fonte),
    // e expostas ao Tailwind pelo tokens.css.
    const fontes = readFileSync(join(import.meta.dirname, "../src/estilos/fontes.css"), "utf8");
    expect(fontes).toMatch(/--fonte-sans:\s*"Geist Variable"/);
    expect(fontes).toMatch(/--fonte-mono:\s*"Geist Mono Variable"/);
    expect(todas.get("--font-sans")).toBe("var(--fonte-sans)");
    expect(todas.get("--font-mono")).toBe("var(--fonte-mono)");
    expect(todas.get("--color-primary")).toBe("var(--primary)");
    expect(todas.get("--color-sidebar-accent")).toBe("var(--sidebar-accent)");
    expect(todas.get("--color-chart-5")).toBe("var(--chart-5)");

    for (const [a, b, minimo] of PARES_SHADCN) {
      const razao = contraste(resolverParaHex(a, todas), resolverParaHex(b, todas));
      expect(razao, `${a} sobre ${b} = ${razao.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimo);
    }
  });
});
