import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Regra: apps/portal não importa nada de apps/crm (espaços separados; código compartilhado vai em packages/).
const raizPortal = resolve(import.meta.dirname, "../..");
const raizCrm = resolve(raizPortal, "../crm");

const IMPORTACOES = /(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|^\s*import\s*["']([^"']+)["']/gm;

function especificadores(codigo: string): string[] {
  return [...codigo.matchAll(IMPORTACOES)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
}

/** Devolve os imports de `arquivo` que chegam ao código do CRM (por caminho relativo ou pelo pacote). */
function violacoes(arquivo: string, codigo: string): string[] {
  return especificadores(codigo).filter((spec) => {
    if (spec.startsWith(".")) {
      const alvo = resolve(dirname(arquivo), spec);
      return alvo === raizCrm || alvo.startsWith(raizCrm + sep);
    }
    return spec === "@mosaico-crm/crm" || spec.startsWith("@mosaico-crm/crm/");
  });
}

function fontes(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return fontes(caminho);
    return /\.(tsx?|mts|mjs)$/.test(caminho) ? [caminho] : [];
  });
}

describe("arquitetura do portal", () => {
  it("portal_nao_importa_apps_crm", () => {
    // Este arquivo tem os casos sintéticos da própria regra: ele não entra na varredura.
    const estePacote = resolve(import.meta.dirname, "portal-nao-importa-crm.test.ts");
    const achados = fontes(join(raizPortal, "src"))
      .concat(fontes(join(raizPortal, "test")))
      .filter((f) => resolve(f) !== estePacote)
      .flatMap((f) => violacoes(f, readFileSync(f, "utf8")).map((spec) => `${f}: ${spec}`));
    expect(achados).toEqual([]);
  });

  it("a_regra_pega_import_relativo_para_o_crm_e_pacote_do_crm", () => {
    const arquivo = join(raizPortal, "src/app/falso.ts");
    expect(violacoes(arquivo, 'import { x } from "../../../crm/src/api/cliente";')).toHaveLength(1);
    expect(violacoes(arquivo, 'export * from "@mosaico-crm/crm/src/api/cliente";')).toHaveLength(1);
    expect(violacoes(arquivo, 'const m = await import("../../../crm/src/app/rotas");')).toHaveLength(1);
    // Pacotes do workspace permitidos e import do próprio portal passam.
    expect(violacoes(arquivo, 'import { MOTIVOS_ERRO } from "@mosaico-crm/contracts";')).toEqual([]);
    expect(violacoes(arquivo, 'import { Casca } from "../app/casca";')).toEqual([]);
  });
});
