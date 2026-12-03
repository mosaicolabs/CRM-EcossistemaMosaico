import { createHash } from "node:crypto";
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

/*
 * SHA-256 dos arquivos oficiais da marca, calculados em 02/12/2026 com `shasum -a 256` sobre
 * Produtos-Mosaico/marca/fontes/Work_Sans/ (fora deste repositório; por isso valores fixos).
 */
const SHA256_TTF_OFICIAL = "ba2b438482aa1635bd2fff7c30083570049fbdd8ced197a5dc87ca2d901804f7";
const SHA256_OFL_OFICIAL = "4f8cbaf2a5494148a8064db9b5eb7c23a0f9098683244803b11c0eec857b81a9";

function sha256(caminho: string): string {
  return createHash("sha256").update(readFileSync(caminho)).digest("hex");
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
    expect(sha256(resolve(raizDoPacote, "src/fontes/WorkSans-VariableFont_wght.ttf"))).toBe(SHA256_TTF_OFICIAL);
    expect(sha256(resolve(raizDoPacote, "src/fontes/OFL.txt"))).toBe(SHA256_OFL_OFICIAL);
  });
});
