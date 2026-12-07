import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const aqui = dirname(fileURLToPath(import.meta.url));
const pastaContratos = resolve(aqui, "../src");
const schemaPrisma = resolve(aqui, "../../database/prisma/schema.prisma");

/** Piso de arquivos de contrato lidos: impede que o teste passe porque não leu nada. */
const MINIMO_ARQUIVOS_CONTRATO = 15;

/**
 * Remove comentários `//` e de bloco, preservando literais de texto (aspas simples, duplas e
 * crase), para que um `//` dentro de uma string não encurte o trecho analisado.
 */
export function removerComentarios(fonte: string): string {
  let saida = "";
  let i = 0;
  while (i < fonte.length) {
    const c = fonte.charAt(i);
    const prox = fonte.charAt(i + 1);
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < fonte.length && fonte.charAt(j) !== c) {
        if (fonte.charAt(j) === "\\") j++;
        j++;
      }
      saida += fonte.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && prox === "/") {
      const fim = fonte.indexOf("\n", i);
      i = fim === -1 ? fonte.length : fim;
    } else if (c === "/" && prox === "*") {
      const fim = fonte.indexOf("*/", i + 2);
      i = fim === -1 ? fonte.length : fim + 2;
    } else {
      saida += c;
      i++;
    }
  }
  return saida;
}

/** Linhas (com número) em que aparece `cpf`, sem diferenciar maiúsculas. */
function achadosCpf(nome: string, texto: string): string[] {
  return texto
    .split("\n")
    .map((linha, indice) => ({ linha, numero: indice + 1 }))
    .filter(({ linha }) => /cpf/i.test(linha))
    .map(({ linha, numero }) => `${nome}:${numero}: ${linha.trim()}`);
}

describe("contracts.sem_cpf", () => {
  it("remove_comentarios_preserva_textos", () => {
    const fonte = 'const url = "https://x"; // cpf aqui\n/* cpf\nem bloco */ const y = `a // b`;';
    const limpa = removerComentarios(fonte);
    expect(limpa).toContain('"https://x"');
    expect(limpa).toContain("`a // b`");
    expect(limpa).not.toMatch(/cpf/i);
  });

  it("nenhum_campo_cpf_na_fase_2", () => {
    const schema = removerComentarios(readFileSync(schemaPrisma, "utf8"));
    expect(schema).toMatch(/^model\s+\w+/m);

    const arquivos = readdirSync(pastaContratos).filter((nome) => nome.endsWith(".ts")).sort();
    expect(arquivos.length).toBeGreaterThanOrEqual(MINIMO_ARQUIVOS_CONTRATO);

    const achados = achadosCpf("schema.prisma", schema);
    for (const nome of arquivos) {
      const texto = removerComentarios(readFileSync(join(pastaContratos, nome), "utf8"));
      achados.push(...achadosCpf(`src/${nome}`, texto));
    }
    expect(achados).toEqual([]);
  });
});
