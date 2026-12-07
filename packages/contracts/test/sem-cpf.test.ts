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
 * Pontuação e palavras-chave após as quais um `/` abre literal de regex (e não divisão).
 * Conservador: na dúvida, o `/` é tratado como divisão, e o texto segue como código.
 */
const ANTES_DE_REGEX = /(?:[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|do|else|in|of|void|delete|throw|new|yield|await))$/;

/** Posição logo após o literal de regex que começa em `inicio`, ou `null` se não fechar na linha. */
function fimDoLiteralRegex(fonte: string, inicio: number): number | null {
  let dentroDaClasse = false;
  let j = inicio + 1;
  while (j < fonte.length) {
    const c = fonte.charAt(j);
    if (c === "\n") return null;
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === "[") dentroDaClasse = true;
    else if (c === "]") dentroDaClasse = false;
    else if (c === "/" && !dentroDaClasse) {
      j++;
      while (j < fonte.length && /[a-z]/i.test(fonte.charAt(j))) j++;
      return j;
    }
    j++;
  }
  return null;
}

/**
 * Remove comentários `//` e de bloco, preservando textos (aspas simples, duplas e crase) e
 * literais de regex. As quebras de linha dos comentários de bloco são mantidas, então o número
 * de linha de cada trecho continua o do arquivo original.
 */
function removerComentarios(fonte: string): string {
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
      const fimBloco = fim === -1 ? fonte.length : fim + 2;
      saida += fonte.slice(i, fimBloco).replace(/[^\n]/g, "");
      i = fimBloco;
    } else if (c === "/" && (saida.trimEnd() === "" || ANTES_DE_REGEX.test(saida.trimEnd().slice(-12)))) {
      const fimRegex = fimDoLiteralRegex(fonte, i);
      if (fimRegex === null) {
        saida += c;
        i++;
      } else {
        saida += fonte.slice(i, fimRegex);
        i = fimRegex;
      }
    } else {
      saida += c;
      i++;
    }
  }
  return saida;
}

/** Linhas (com número do arquivo original) em que aparece `cpf`, sem diferenciar maiúsculas. */
function achadosCpf(nome: string, fonte: string): string[] {
  return removerComentarios(fonte)
    .split("\n")
    .map((linha, indice) => ({ linha, numero: indice + 1 }))
    .filter(({ linha }) => /cpf/i.test(linha))
    .map(({ linha, numero }) => `${nome}:${numero}: ${linha.trim()}`);
}

describe("contracts.sem_cpf", () => {
  it("comentario_nao_conta_mas_texto_conta", () => {
    expect(achadosCpf("f.ts", 'const url = "https://x"; // cpf aqui')).toEqual([]);
    expect(achadosCpf("f.ts", 'const s = "cpf";')).toEqual(['f.ts:1: const s = "cpf";']);
  });

  it("regex_com_barra_dupla_nao_esconde_cpf", () => {
    expect(achadosCpf("f.ts", String.raw`const ok = /https?:\/\//.test(cpf);`)).toEqual([
      "f.ts:1: const ok = /https?:\\/\\//.test(cpf);",
    ]);
    expect(achadosCpf("f.ts", String.raw`const r = /a\/*b/; const cpf = 1;`)).toEqual([
      "f.ts:1: const r = /a\\/*b/; const cpf = 1;",
    ]);
  });

  it("divisao_nao_e_tratada_como_regex", () => {
    expect(achadosCpf("f.ts", "const d = a / b; const cpf = 1; // x / y")).toEqual([
      "f.ts:1: const d = a / b; const cpf = 1;",
    ]);
  });

  it("comentario_de_bloco_preserva_numero_das_linhas", () => {
    const fonte = "const a = 1; /* linha um\ncpf no bloco\n*/ const b = 2;\nconst cpf = 3;";
    expect(achadosCpf("f.ts", fonte)).toEqual(["f.ts:4: const cpf = 3;"]);
  });

  it("texto_de_crase_com_barra_dupla_nao_encurta_a_linha", () => {
    expect(achadosCpf("f.ts", "const t = `a // b`; const cpf = 1;")).toEqual([
      "f.ts:1: const t = `a // b`; const cpf = 1;",
    ]);
  });

  it("nenhum_campo_cpf_na_fase_2", () => {
    const schema = readFileSync(schemaPrisma, "utf8");
    expect(removerComentarios(schema)).toMatch(/^model\s+\w+/m);

    const arquivos = readdirSync(pastaContratos).filter((nome) => nome.endsWith(".ts")).sort();
    expect(arquivos.length).toBeGreaterThanOrEqual(MINIMO_ARQUIVOS_CONTRATO);

    const achados = achadosCpf("schema.prisma", schema);
    for (const nome of arquivos) {
      achados.push(...achadosCpf(`src/${nome}`, readFileSync(join(pastaContratos, nome), "utf8")));
    }
    expect(achados).toEqual([]);
  });
});
