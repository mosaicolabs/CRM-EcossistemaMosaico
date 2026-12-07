import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cruise, type ICruiseOptions } from "dependency-cruiser";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
      "casos-de-uso-so-dominio-e-kernel",
      "dominio-isolado",
      "dubles-fora-da-producao",
      "fora-de-modulos-so-pela-api-publica",
      "modulo-so-pela-api-publica",
      "painel-nao-importa-casos-de-uso-de-outros-modulos",
      "testes-fora-da-producao",
    ]);
  });

  it("painel_nao_importa_casos_de_uso_de_outros_modulos", async () => {
    const violacoes = await rodarCruise(fixtures);
    const doPainel = violacoes.filter((v) => v.de.includes("modules/painel/"));
    // Importar o index de outro módulo é permitido em geral, mas não para o painel; o tipo do
    // usuário pelo index do `acesso` continua permitido.
    expect(doPainel).toEqual([
      { regra: "painel-nao-importa-casos-de-uso-de-outros-modulos", de: expect.stringContaining("painel/adaptadores/viola-painel.ts"), para: expect.stringContaining("modules/exemplo/index.ts") },
    ]);
  });

  it("modulo_parceiros_segue_as_mesmas_regras", async () => {
    // O módulo `parceiros` (plano 006, Tarefa B) entra nas regras genéricas, sem citar o nome.
    const doParceiros = (await rodarCruise(fixtures))
      .filter((v) => v.de.includes("modules/parceiros/"))
      .sort((a, b) => a.regra.localeCompare(b.regra));
    expect(doParceiros).toEqual([
      { regra: "casos-de-uso-sem-adaptadores", de: expect.stringContaining("parceiros/casos-de-uso/viola-adaptador.ts"), para: expect.stringContaining("parceiros/adaptadores/") },
      { regra: "modulo-so-pela-api-publica", de: expect.stringContaining("parceiros/adaptadores/viola-interno.ts"), para: expect.stringContaining("modules/exemplo/dominio/") },
    ]);
  });

  it("modulo_vendas_segue_as_mesmas_regras", async () => {
    // O módulo `vendas` (plano 006, Tarefa C) entra nas regras genéricas, como o `parceiros`.
    const doVendas = (await rodarCruise(fixtures))
      .filter((v) => v.de.includes("modules/vendas/"))
      .sort((a, b) => a.regra.localeCompare(b.regra));
    expect(doVendas).toEqual([
      { regra: "casos-de-uso-sem-adaptadores", de: expect.stringContaining("vendas/casos-de-uso/viola-adaptador.ts"), para: expect.stringContaining("vendas/adaptadores/") },
      { regra: "modulo-so-pela-api-publica", de: expect.stringContaining("vendas/adaptadores/viola-interno.ts"), para: expect.stringContaining("modules/exemplo/dominio/") },
    ]);
  });

  it("codigo_real_sem_violacoes", async () => {
    expect(await rodarCruise(codigoReal)).toEqual([]);
  });

  it("modulo_afiliados_respeita_dependencias", async () => {
    // O módulo novo (Fase 2): nenhuma violação dentro dele, nem ao falar com outro módulo.
    const doAfiliados = (await rodarCruise(codigoReal)).filter(
      (v) => v.de.includes("modules/afiliados/") || v.para.includes("modules/afiliados/"),
    );
    expect(doAfiliados).toEqual([]);
  });

  it("dubles_importados_pela_api_publica_ou_fora_de_modules_sao_pegos", async () => {
    const violacoes = (await rodarCruise(fixtures)).filter((v) => v.regra === "dubles-fora-da-producao");
    expect(violacoes.map((v) => v.de).sort()).toEqual([
      expect.stringContaining("src/http/usa-duble.ts"),
      expect.stringContaining("src/modules/terceiro/index.ts"),
    ]);
  });

  it("codigo_fora_de_modules_so_importa_modulo_pelo_index", async () => {
    const violacoes = (await rodarCruise(fixtures)).filter(
      (v) => v.regra === "fora-de-modulos-so-pela-api-publica",
    );
    // http/importa-interno.ts viola (caminho interno); http/importa-index.ts importa o index e passa.
    expect(violacoes).toHaveLength(1);
    expect(violacoes[0]?.de).toContain("src/http/importa-interno.ts");
    expect(violacoes[0]?.para).toContain("modules/exemplo/dominio/entidade.ts");
  });

  it("casos_de_uso_nao_importam_infra_http_banco_express_nem_clerk", async () => {
    const violacoes = (await rodarCruise(fixtures)).filter(
      (v) => v.regra === "casos-de-uso-so-dominio-e-kernel",
    );
    // Todas saem do mesmo arquivo; permitido.ts (domínio próprio + kernel) e o import de
    // adaptadores/ (já pego, com mensagem própria, por casos-de-uso-sem-adaptadores) não entram.
    expect(new Set(violacoes.map((v) => v.de))).toEqual(
      new Set([expect.stringContaining("modules/exemplo/casos-de-uso/viola-casos-de-uso-infra.ts")]),
    );
    const destinos = violacoes.map((v) => v.para);
    for (const alvo of [/(?:^|\/)infra\/banco\//, /(?:^|\/)http\//, /database/, /express/, /@clerk\//]) {
      expect(destinos.some((d) => alvo.test(d)), `destino ${alvo} não foi pego`).toBe(true);
    }
    expect(violacoes).toHaveLength(5);
  });

  it("dominio_nao_importa_infra_nem_express", async () => {
    const violacoes = (await rodarCruise(fixtures)).filter(
      (v) => v.regra === "dominio-isolado" && v.de.includes("dominio/viola-dominio-infra.ts"),
    );
    expect(violacoes.map((v) => v.para).sort()).toEqual([
      expect.stringContaining("express"),
      expect.stringContaining("infra/banco/transacao.ts"),
    ]);
  });

  it("regra_vale_para_modulo_novo", async () => {
    const violacoes = await rodarCruise(fixtures);
    const doModuloNovo = violacoes.filter((v) => v.de.includes("modules/outro/"));
    // Importar o index do outro módulo é permitido; só o acesso a caminho interno é pego.
    expect(doModuloNovo.map((v) => v.regra)).toEqual(["modulo-so-pela-api-publica"]);
    expect(doModuloNovo[0]?.para).toContain("modules/exemplo/dominio/");
  });

  describe("kernel_resolvido_no_layout_do_workspace", () => {
    let tmp = "";
    const escrever = (rel: string, conteudo: string) => {
      const alvo = path.join(tmp, rel);
      mkdirSync(path.dirname(alvo), { recursive: true });
      writeFileSync(alvo, conteudo);
    };
    const dominio = "apps/api/src/modules/m/dominio/a.ts";

    beforeAll(() => {
      tmp = mkdtempSync(path.join(os.tmpdir(), "arq-kernel-"));
      escrever("packages/kernel/src/index.ts", "export const k = 1;\n");
      escrever("apps/api/node_modules/@mosaico-crm/kernel/src/index.ts", "export const k = 1;\n");
      escrever("apps/api/node_modules/terceiro/index.ts", "export const t = 1;\n");
      escrever("apps/api/node_modules/@mosaico-crm/kernel-falso/index.ts", "export const f = 1;\n");
    });
    afterAll(() => rmSync(tmp, { recursive: true, force: true }));

    const violacoesDe = async (importacao: string) => {
      escrever(dominio, `import { x } from "${importacao}";\nexport const y = x;\n`);
      const v = await rodarCruise(path.join(tmp, "apps/api/src"));
      return v.filter((i) => i.regra === "dominio-isolado");
    };

    it("kernel_via_packages_resolvido_e_permitido", async () => {
      expect(await violacoesDe("../../../../../../packages/kernel/src/index.js")).toEqual([]);
    });

    it("kernel_via_node_modules_resolvido_e_permitido", async () => {
      expect(
        await violacoesDe("../../../../node_modules/@mosaico-crm/kernel/src/index.js"),
      ).toEqual([]);
    });

    it("terceiro_e_pacote_parecido_continuam_proibidos", async () => {
      expect(await violacoesDe("../../../../node_modules/terceiro/index.js")).toHaveLength(1);
      expect(
        await violacoesDe("../../../../node_modules/@mosaico-crm/kernel-falso/index.js"),
      ).toHaveLength(1);
    });
  });
});
