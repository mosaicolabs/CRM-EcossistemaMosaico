import { describe, expect, it } from "vitest";
import { executarSemearCatalogo } from "../../src/cli/semear-catalogo.js";
import { criarMundoCatalogo, REQUEST_ID } from "../catalogo/mundo.js";

describe("cli.semear-catalogo", () => {
  it("semeia_e_repetir_nao_cria_nada_sem_imprimir_valores_de_chave", async () => {
    const m = criarMundoCatalogo();
    const saida: string[] = [];
    const escrever = (t: string) => saida.push(t);
    expect(await executarSemearCatalogo({ semearCatalogo: m.semear, escrever })).toBe(0);
    expect(await executarSemearCatalogo({ semearCatalogo: m.semear, escrever })).toBe(0);
    expect(saida).toEqual([
      "Catálogo semeado (versão 1): 20 itens criados.",
      "Catálogo: seed versão 1 já aplicado; nada a fazer.",
    ]);
    expect(saida.join("\n")).not.toMatch(/cf_/);
  });

  it("seed_conflito_de_nome_nao_derruba_subida", async () => {
    const m = criarMundoCatalogo();
    // O CEO criou "AVENOS" antes do primeiro seed: o seed não briga, ignora e informa.
    const avenos = await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "AVENOS", requestId: REQUEST_ID });
    expect(avenos.ok).toBe(true);
    const saida: string[] = [];
    expect(await executarSemearCatalogo({ semearCatalogo: m.semear, escrever: (t) => saida.push(t) })).toBe(0);
    expect(saida).toEqual([
      "Catálogo semeado (versão 1): 19 itens criados.",
      'Ignorados porque o nome já está em uso: conta "AVENOS".',
    ]);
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
