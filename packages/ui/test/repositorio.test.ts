import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lerArquivo, raizDoPacote, raizDoRepositorio } from "./ajudas";

const IGNORADAS = new Set(["node_modules", ".git", ".superpowers", "dist", "coverage", ".turbo", ".vite", ".cache"]);

function percorrer(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    if (IGNORADAS.has(nome)) return [];
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? percorrer(caminho) : [caminho];
  });
}

describe("repositório", () => {
  it("sem_phosphor_no_repositorio", () => {
    const arquivos = percorrer(raizDoRepositorio);
    const manifestos = arquivos.filter((f) => f.endsWith("package.json") || f.endsWith("pnpm-lock.yaml"));
    expect(manifestos.length).toBeGreaterThan(3);
    for (const manifesto of manifestos) {
      expect(readFileSync(manifesto, "utf8"), manifesto).not.toContain("phosphor");
    }
    const importaPhosphor = /(from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']@phosphor-icons/;
    const fontes = arquivos.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f) && !f.endsWith("repositorio.test.ts"));
    expect(fontes.length).toBeGreaterThan(10);
    for (const fonte of fontes) {
      expect(readFileSync(fonte, "utf8"), fonte).not.toMatch(importaPhosphor);
    }
  });

  it("fonte_geist_local", () => {
    const css = lerArquivo(resolve(raizDoPacote, "src/estilos/fontes.css"));
    expect(css).toContain("@fontsource-variable/geist\";");
    expect(css).toContain("@fontsource-variable/geist-mono\";");
    expect(css).not.toMatch(/googleapis|gstatic|https?:\/\//i);
    expect(existsSync(resolve(raizDoPacote, "src/fontes")), "Work Sans saiu do CRM").toBe(false);
    const manifesto = JSON.parse(lerArquivo(resolve(raizDoPacote, "package.json"))) as { dependencies: Record<string, string> };
    for (const pacote of ["@fontsource-variable/geist", "@fontsource-variable/geist-mono", "lucide-react"]) {
      expect(manifesto.dependencies[pacote], pacote).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
