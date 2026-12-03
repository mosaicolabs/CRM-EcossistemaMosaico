import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lerArquivo, raizDoPacote, raizDoRepositorio } from "./ajudas";

const IGNORADAS = new Set(["node_modules", ".git", ".superpowers", "dist", "coverage"]);

function percorrer(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    if (IGNORADAS.has(nome)) return [];
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? percorrer(caminho) : [caminho];
  });
}

describe("repositório", () => {
  it("sem_lucide_no_repositorio", () => {
    const arquivos = percorrer(raizDoRepositorio);
    const manifestos = arquivos.filter((f) => f.endsWith("package.json") || f.endsWith("pnpm-lock.yaml"));
    expect(manifestos.length).toBeGreaterThan(3);
    for (const manifesto of manifestos) {
      expect(readFileSync(manifesto, "utf8"), manifesto).not.toContain("lucide");
    }
    const importaLucide = /(from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']lucide-react/;
    const fontes = arquivos.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f));
    expect(fontes.length).toBeGreaterThan(10);
    for (const fonte of fontes) {
      expect(readFileSync(fonte, "utf8"), fonte).not.toMatch(importaLucide);
    }
  });

  it("fonte_work_sans_local", () => {
    const css = lerArquivo(resolve(raizDoPacote, "src/estilos/fontes.css"));
    expect(css).toMatch(/font-family:\s*"Work Sans"/);
    expect(css).toContain("../fontes/WorkSans-VariableFont_wght.ttf");
    expect(css).toMatch(/font-weight:\s*100 900/);
    expect(css).not.toMatch(/googleapis|gstatic|https?:\/\//i);
    const original = readFileSync(resolve(raizDoRepositorio, "../marca/fontes/Work_Sans/WorkSans-VariableFont_wght.ttf"));
    const copia = readFileSync(resolve(raizDoPacote, "src/fontes/WorkSans-VariableFont_wght.ttf"));
    expect(copia.equals(original)).toBe(true);
    const ofl = readFileSync(resolve(raizDoPacote, "src/fontes/OFL.txt"));
    expect(ofl.equals(readFileSync(resolve(raizDoRepositorio, "../marca/fontes/Work_Sans/OFL.txt")))).toBe(true);
  });
});
