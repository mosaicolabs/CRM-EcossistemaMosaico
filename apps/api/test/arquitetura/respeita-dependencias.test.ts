import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cruise, type ICruiseOptions } from "dependency-cruiser";
import { describe, expect, it } from "vitest";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizApi = path.resolve(aqui, "../..");
const configCruiser = createRequire(import.meta.url)(
  path.join(raizApi, ".dependency-cruiser.cjs"),
) as ICruiseOptions["ruleSet"];

interface Violacao {
  regra: string;
  de: string;
  para: string;
}

/** Roda o dependency-cruiser em `raiz` com as regras do app e devolve só as violações. */
async function rodarCruise(raiz: string): Promise<Violacao[]> {
  const resultado = await cruise(
    [raiz],
    { ruleSet: configCruiser, validate: true, baseDir: raizApi },
    { extensionAlias: { ".js": [".ts", ".js"] } },
  );
  const saida = resultado.output;
  if (typeof saida === "string") throw new Error("saida inesperada do cruise");
  return saida.summary.violations.map((v) => ({
    regra: v.rule.name,
    de: v.from,
    para: v.to,
  }));
}

const fixtures = path.join(raizApi, "test/arquitetura/fixtures/violacoes/src");
const codigoReal = path.join(raizApi, "src");

describe("arquitetura.respeita-dependencias", () => {
  it("fixture_com_violacoes_e_reprovada", async () => {
    const violacoes = await rodarCruise(fixtures);
    const regras = new Set(violacoes.map((v) => v.regra));
    expect([...regras].sort()).toEqual([
      "casos-de-uso-sem-adaptadores",
      "dominio-isolado",
      "modulo-so-pela-api-publica",
    ]);
  });

  it("codigo_real_sem_violacoes", async () => {
    expect(await rodarCruise(codigoReal)).toEqual([]);
  });

  it("regra_vale_para_modulo_novo", async () => {
    const violacoes = await rodarCruise(fixtures);
    const doModuloNovo = violacoes.filter((v) => v.de.includes("modules/outro/"));
    // Importar o index do outro módulo é permitido; só o acesso a caminho interno é pego.
    expect(doModuloNovo.map((v) => v.regra)).toEqual(["modulo-so-pela-api-publica"]);
    expect(doModuloNovo[0]?.para).toContain("modules/exemplo/dominio/");
  });
});
