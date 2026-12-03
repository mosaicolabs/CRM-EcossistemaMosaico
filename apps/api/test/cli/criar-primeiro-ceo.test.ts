import { describe, expect, it } from "vitest";
import { executarCriarPrimeiroCeo } from "../../src/cli/criar-primeiro-ceo.js";
import { criarMundo } from "../acesso/mundo.js";

describe("cli.criar-primeiro-ceo", () => {
  it("criar_primeiro_ceo_recusa_com_usuarios_existentes", async () => {
    const m = criarMundo();
    await m.semear({ perfil: "CEO" });
    const saida: string[] = [];
    const codigo = await executarCriarPrimeiroCeo(
      ["--email", "ceo@exemplo.test", "--nome", "Fulano Sigiloso"],
      { criarPrimeiroCeo: m.criarPrimeiroCeo, escrever: (t) => saida.push(t) },
    );
    expect(codigo).toBe(1);
    expect(saida.join("\n")).not.toContain("ceo@exemplo.test");
    expect(saida.join("\n")).not.toContain("Fulano");
  });

  it("cria_e_imprime_so_o_id", async () => {
    const m = criarMundo();
    const saida: string[] = [];
    const codigo = await executarCriarPrimeiroCeo(
      ["--email", "ceo@exemplo.test", "--nome", "Fulano Sigiloso"],
      { criarPrimeiroCeo: m.criarPrimeiroCeo, escrever: (t) => saida.push(t) },
    );
    expect(codigo).toBe(0);
    const texto = saida.join("\n");
    expect(texto).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    expect(texto).not.toContain("ceo@exemplo.test");
    expect(texto).not.toContain("Fulano");
  });

  it("argumentos_faltando_falha_sem_ecoar", async () => {
    const m = criarMundo();
    const saida: string[] = [];
    const codigo = await executarCriarPrimeiroCeo(["--email", "x@y.test"], {
      criarPrimeiroCeo: m.criarPrimeiroCeo,
      escrever: (t) => saida.push(t),
    });
    expect(codigo).toBe(1);
    expect(saida.join("\n")).not.toContain("x@y.test");
  });
});
