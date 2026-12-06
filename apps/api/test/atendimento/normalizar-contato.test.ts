import { describe, expect, it } from "vitest";
import { normalizarEmail, normalizarTelefone } from "../../src/modules/atendimento/index.js";

describe("atendimento.normalizar-contato (D6)", () => {
  it("telefone_com_zero_de_tronco_vira_a_mesma_forma_do_sem_zero", () => {
    const esperado = "5521999999999";
    expect(normalizarTelefone("(21) 99999-9999")).toBe(esperado);
    expect(normalizarTelefone("(021) 99999-9999")).toBe(esperado);
    expect(normalizarTelefone("021 99999-9999")).toBe(esperado);
    expect(normalizarTelefone("0 21 99999 9999")).toBe(esperado);
    expect(normalizarTelefone("+55 (21) 99999-9999")).toBe(esperado);
    // fixo de 10 dígitos
    expect(normalizarTelefone("(021) 3333-4444")).toBe("552133334444");
    expect(normalizarTelefone("(21) 3333-4444")).toBe("552133334444");
  });

  it("email_so_em_minusculas_e_sem_espacos", () => {
    expect(normalizarEmail("  A@Exemplo.TEST ")).toBe("a@exemplo.test");
  });
});
