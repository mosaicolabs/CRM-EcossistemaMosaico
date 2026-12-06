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

describe("telas.erros", () => {
  it("nenhuma_tela_exibe_a_mensagem_do_servidor", () => {
    const raiz = join(import.meta.dirname, "../src");
    const proibidos = [/\.message\b/, /\.mensagem\b/, /erro-legivel/, /\bAlertaErro\b/, /\btextoDoErro\b/, /window\.confirm/, /\bconfirm\(/];
    const achados: string[] = [];
    for (const dir of ["paginas", "componentes"]) {
      for (const f of arquivos(join(raiz, dir))) {
        const texto = readFileSync(f, "utf8");
        for (const re of proibidos) if (re.test(texto)) achados.push(`${f}: ${re}`);
      }
    }
    expect(achados).toEqual([]);
  });

  it("error_message_do_erro_da_api_nao_carrega_o_texto_do_servidor", () => {
    const e = new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "SQL xyz a@b.c", requestId: "r" });
    expect(e.message).not.toMatch(/SQL|xyz|a@b\.c/);
  });
});
