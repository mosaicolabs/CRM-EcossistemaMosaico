import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ErroApi } from "../src/api/cliente";

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(caminho) ? [caminho] : [];
  });
}

const PROIBIDOS = [
  /\.message\b/,
  /\.mensagem\b/,
  /erro-legivel/,
  /\bAlertaErro\b/,
  /\btextoDoErro\b/,
  /window\.confirm/,
  /\bconfirm\(/,
  /String\((erro|falha|e|error)\)/,
  /\$\{(erro|falha|error)\}/,
];

/** Arquivos que podem citar `.mensagem`: só o tradutor do envelope, que descarta o texto (ver cliente.ts). */
const EXCECOES = new Set(["api/cliente.ts"]);

function violacoes(texto: string): string[] {
  return PROIBIDOS.filter((re) => re.test(texto)).map(String);
}

describe("telas.erros", () => {
  it("guarda_pega_violacoes_conhecidas", () => {
    expect(violacoes("<p>{erro.message}</p>")).not.toEqual([]);
    expect(violacoes("<p>{`${erro}`}</p>")).not.toEqual([]);
    expect(violacoes("texto(String(falha))")).not.toEqual([]);
    expect(violacoes("if (window.confirm('x'))")).not.toEqual([]);
    expect(violacoes("mensagemAmigavel(erro)")).toEqual([]);
  });

  it("nenhuma_tela_exibe_a_mensagem_do_servidor", () => {
    const raiz = join(import.meta.dirname, "../src");
    const achados: string[] = [];
    for (const dir of ["paginas", "componentes", "erros", "app", "api"]) {
      for (const f of arquivos(join(raiz, dir))) {
        const rel = f.slice(raiz.length + 1);
        if (EXCECOES.has(rel)) continue;
        // Comentários não contam: só o código.
        const codigo = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
        for (const re of violacoes(codigo)) achados.push(`${rel}: ${re}`);
      }
    }
    expect(achados).toEqual([]);
  });

  it("error_message_do_erro_da_api_nao_carrega_o_texto_do_servidor", () => {
    const e = new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "SQL xyz a@b.c", requestId: "r" });
    expect(e.message).not.toMatch(/SQL|xyz|a@b\.c/);
  });
});
