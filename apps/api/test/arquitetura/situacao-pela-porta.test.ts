import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Tarefa F (plano 005): a situação da avaliação chega ao `atendimento` pela porta
 * `SituacoesDeAvaliacao`, e nunca pelo schema `afiliados`. Este teste olha o código-fonte: o
 * `atendimento` não importa o `afiliados` nem toca as tabelas da avaliação.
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

describe("arquitetura.situacao-pela-porta", () => {
  it("situacao_vem_pela_porta_e_nao_pelo_schema", () => {
    const proibidos = [
      /modules\/afiliados/, // import direto do módulo (só a composição liga as duas pontas)
      /\bafiliados\./, // schema `afiliados.*` em SQL ou no Prisma
      /\bprisma\.avaliacao\b/, // tabela da avaliação
      /\bavaliacao\.(findMany|findFirst|findUnique|count)\b/,
      /\bdirecionamento\.(findMany|findFirst)\b/,
    ];
    const violacoes: string[] = [];
    for (const arquivo of arquivosTs(fonteAtendimento)) {
      const codigo = readFileSync(arquivo, "utf8");
      for (const padrao of proibidos) {
        if (padrao.test(codigo)) violacoes.push(`${path.relative(raizApi, arquivo)} ~ ${padrao}`);
      }
    }
    expect(violacoes).toEqual([]);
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
