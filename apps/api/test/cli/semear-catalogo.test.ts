import { describe, expect, it } from "vitest";
import { executarSemearCatalogo } from "../../src/cli/semear-catalogo.js";
import { criarMundoCatalogo } from "../catalogo/mundo.js";

describe("cli.semear-catalogo", () => {
  it("semeia_e_repetir_nao_cria_nada_sem_imprimir_valores_de_chave", async () => {
    const m = criarMundoCatalogo();
    const saida: string[] = [];
    const escrever = (t: string) => saida.push(t);
    expect(await executarSemearCatalogo({ semearCatalogo: m.semear, escrever })).toBe(0);
    expect(await executarSemearCatalogo({ semearCatalogo: m.semear, escrever })).toBe(0);
    expect(saida).toEqual(["Catálogo semeado: 20 itens criados.", "Catálogo semeado: 0 itens criados."]);
    expect(saida.join("\n")).not.toMatch(/cf_/);
  });

  it("falha_devolve_codigo_1", async () => {
    const saida: string[] = [];
    const codigo = await executarSemearCatalogo({
      semearCatalogo: { executar: async () => ({ ok: false, erro: { codigo: "CONFLITO", mensagem: "x" } }) },
      escrever: (t) => saida.push(t),
    });
    expect(codigo).toBe(1);
    expect(saida).toEqual(["Falha: CONFLITO: x"]);
  });
});
