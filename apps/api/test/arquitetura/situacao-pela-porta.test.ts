import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Tarefa F (plano 005): a situação da avaliação chega ao `atendimento` pela porta
 * `SituacoesDeAvaliacao`, e nunca pelo schema `afiliados`. Este teste lê o código-fonte do
 * `atendimento`: nenhum import (relativo ou por caminho do módulo) chega ao `afiliados`, e nenhum
 * SQL ou acesso Prisma toca o schema ou as tabelas da avaliação.
 */

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizApi = path.resolve(aqui, "../..");
const fonteAtendimento = path.join(raizApi, "src/modules/atendimento");
const fonteAfiliados = path.join(raizApi, "src/modules/afiliados");

function arquivosTs(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = path.join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosTs(caminho);
    return nome.endsWith(".ts") ? [caminho] : [];
  });
}

/** Especificadores de import/export/import() de um arquivo, como aparecem no código. */
function especificadores(codigo: string): string[] {
  const padroes = [
    /\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  ];
  return padroes.flatMap((re) => [...codigo.matchAll(re)].map((m) => m[1]!));
}

/**
 * Especificadores de `codigo` (do arquivo `arquivo`) que chegam ao módulo `afiliados`. Relativo
 * é resolvido a partir do arquivo; caminho que contenha `modules/afiliados` é recusado direto.
 */
export function importsParaAfiliados(codigo: string, arquivo: string): string[] {
  return especificadores(codigo).filter((spec) => {
    if (spec.startsWith(".")) {
      const alvo = path.resolve(path.dirname(arquivo), spec);
      return alvo === fonteAfiliados || alvo.startsWith(fonteAfiliados + path.sep);
    }
    return /(^|\/)modules\/afiliados(\/|$)/.test(spec);
  });
}

describe("arquitetura.situacao-pela-porta", () => {
  it("situacao_vem_pela_porta_e_nao_pelo_schema", () => {
    const schemaEAcessos = [
      /\bafiliados\.(avaliacao|decisao|direcionamento|entrevista|liberacao|transicao_avaliacao|nota_avaliacao|marcacao_criterio)\b/,
      /\bafiliados\.[a-z_]+\b/, // schema `afiliados.*` em SQL ou em `$queryRaw`
      /\bprisma\.avaliacao\b/, // tabela da avaliação
      /\bavaliacao\.(findMany|findFirst|findUnique|count)\b/,
      /\bdirecionamento\.(findMany|findFirst)\b/,
    ];
    const violacoes: string[] = [];
    for (const arquivo of arquivosTs(fonteAtendimento)) {
      const codigo = readFileSync(arquivo, "utf8");
      for (const spec of importsParaAfiliados(codigo, arquivo)) {
        violacoes.push(`${path.relative(raizApi, arquivo)} importa ${spec}`);
      }
      for (const padrao of schemaEAcessos) {
        if (padrao.test(codigo)) violacoes.push(`${path.relative(raizApi, arquivo)} ~ ${padrao}`);
      }
    }
    expect(violacoes).toEqual([]);
  });

  it("detecta_import_relativo_e_por_caminho_ate_o_afiliados", () => {
    // Prova da detecção, sem arquivo de produção: um import relativo e um por caminho devem acusar,
    // e um import entre módulos que não chegam ao afiliados não.
    const arquivo = path.join(fonteAtendimento, "entrada/exemplo.ts");
    expect(importsParaAfiliados('import { X } from "../../afiliados/index.js";', arquivo)).toEqual(["../../afiliados/index.js"]);
    expect(importsParaAfiliados('export * from "../afiliados/index.js";', path.join(fonteAtendimento, "index.ts"))).toEqual([
      "../afiliados/index.js",
    ]);
    expect(importsParaAfiliados('const m = await import("../../../modules/afiliados/index.js");', arquivo)).toEqual([
      "../../../modules/afiliados/index.js",
    ]);
    expect(importsParaAfiliados('import "@mosaico-crm/x/modules/afiliados/index.js";', arquivo)).toEqual([
      "@mosaico-crm/x/modules/afiliados/index.js",
    ]);
    expect(importsParaAfiliados('import { P } from "../../catalogo/index.js";', arquivo)).toEqual([]);
    expect(importsParaAfiliados('import { P } from "../portas-situacoes.js";', arquivo)).toEqual([]);
  });

  it("afiliados_implementa_a_porta_e_a_exporta_pelo_index", async () => {
    // O adaptador do módulo `afiliados` existe e sai pela API pública; o atendimento só conhece a porta.
    const publico = await import("../../src/modules/afiliados/index.js");
    expect(typeof publico.SituacoesDeAvaliacaoPrisma).toBe("function");
    const codigoAfiliados = arquivosTs(fonteAfiliados)
      .map((a) => readFileSync(a, "utf8"))
      .join("\n");
    expect(codigoAfiliados).toMatch(/implements SituacoesDeAvaliacao/);
  });
});
