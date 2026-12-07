import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { MOTIVOS_ERRO } from "@mosaico-crm/contracts";
import { describe, expect, it } from "vitest";
import { ErroApi } from "../src/api/cliente";
import { mensagemAmigavel } from "../src/erros/mensagens";

const erro = (p: Partial<ConstructorParameters<typeof ErroApi>[0]> = {}) =>
  new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "x", requestId: "req-123", ...p });

describe("erros.mensagens do portal", () => {
  it("todo_motivo_tem_mensagem", () => {
    const generica = mensagemAmigavel(erro({ motivo: "MOTIVO_QUE_NAO_EXISTE" })).descricao;
    for (const motivo of MOTIVOS_ERRO) {
      const m = mensagemAmigavel(erro({ motivo }));
      expect(m.titulo, motivo).not.toBe("");
      expect(m.descricao, motivo).not.toBe("");
      // Motivo conhecido nunca cai no texto genérico do conflito.
      expect(m.descricao, motivo).not.toBe(generica);
    }
  });

  it("mensagem_do_servidor_nunca_aparece", () => {
    const servidor = "SQL xyz: relation lead does not exist a@b.c";
    for (const e of [
      erro({ mensagem: servidor, motivo: "LEAD_JA_NA_ETAPA" }),
      erro({ mensagem: servidor }),
      erro({ mensagem: servidor, status: 400, codigo: "VALIDACAO", campo: "valorCentavos" }),
      erro({ mensagem: servidor, status: 500, codigo: "INTERNO" }),
      erro({ mensagem: servidor, status: 418, codigo: "ESTRANHO" }),
    ]) {
      expect(JSON.stringify(mensagemAmigavel(e))).not.toMatch(/SQL|xyz|relation|a@b\.c/);
    }
  });

  it("codigo_desconhecido_vira_texto_generico", () => {
    const esperado = mensagemAmigavel(new Error("qualquer"));
    expect(mensagemAmigavel(erro({ status: 418, codigo: "ALGO_NOVO" }))).toEqual(esperado);
    expect(mensagemAmigavel("texto solto")).toEqual(esperado);
    expect(mensagemAmigavel(null)).toEqual(esperado);
  });

  it("request_id_so_em_falha_do_servidor", () => {
    expect(mensagemAmigavel(erro({ status: 503, codigo: "INDISPONIVEL" })).suporte).toBe("req-123");
    expect(mensagemAmigavel(erro({ motivo: "LEAD_JA_NA_ETAPA" })).suporte).toBeUndefined();
    expect(mensagemAmigavel(erro({ status: 403, codigo: "SEM_PERMISSAO" })).suporte).toBeUndefined();
  });

  it("venda_sem_valor_e_lead_ja_na_etapa_tem_texto_proprio", () => {
    expect(mensagemAmigavel(erro({ status: 400, codigo: "VALIDACAO", motivo: "VENDA_EXIGE_VALOR" })).titulo).toMatch(/valor/i);
    expect(mensagemAmigavel(erro({ motivo: "LEAD_JA_NA_ETAPA" })).titulo).toMatch(/etapa/i);
  });
});

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(caminho) ? [caminho] : [];
  });
}

const PROIBIDOS = [/\.message\b/, /\.mensagem\b/, /window\.confirm/, /\bconfirm\(/, /String\((erro|falha|e|error)\)/, /\$\{(erro|falha|error)\}/];

describe("telas.erros do portal", () => {
  it("nenhuma_tela_exibe_a_mensagem_do_servidor", () => {
    const raiz = join(import.meta.dirname, "../src");
    const achados: string[] = [];
    for (const dir of ["paginas", "app", "erros", "api"]) {
      for (const f of arquivos(join(raiz, dir))) {
        const rel = f.slice(raiz.length + 1);
        // Só o tradutor do envelope pode citar `.mensagem`: ele descarta o texto (ver api/cliente.ts).
        if (rel === "api/cliente.ts") continue;
        const codigo = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
        for (const re of PROIBIDOS) if (re.test(codigo)) achados.push(`${rel}: ${re}`);
      }
    }
    expect(achados).toEqual([]);
  });
});
