import { describe, expect, it } from "vitest";
import { lerValorBrl } from "../src/app/valor-brl";

describe("valor em BRL do portal", () => {
  it("converte_pt_br_para_centavos_inteiros", () => {
    expect(lerValorBrl("1.234,56")).toEqual({ ok: true, centavos: 123456 });
    expect(lerValorBrl("1234")).toEqual({ ok: true, centavos: 123400 });
    expect(lerValorBrl("1.234")).toEqual({ ok: true, centavos: 123400 });
    expect(lerValorBrl("0,50")).toEqual({ ok: true, centavos: 50 });
    expect(lerValorBrl("1234,5")).toEqual({ ok: true, centavos: 123450 });
    expect(lerValorBrl("R$ 2.000.000,00")).toEqual({ ok: true, centavos: 200000000 });
  });

  it("bloqueia_zero_negativo_e_formato_ambiguo", () => {
    expect(lerValorBrl("0")).toEqual({ ok: false, motivo: "zero" });
    expect(lerValorBrl("0,00")).toEqual({ ok: false, motivo: "zero" });
    expect(lerValorBrl("-10")).toEqual({ ok: false, motivo: "formato" });
    // Ponto decimal (12.5) não é aceito: no Brasil ele é separador de milhar.
    expect(lerValorBrl("12.5")).toEqual({ ok: false, motivo: "formato" });
    expect(lerValorBrl("1234,567")).toEqual({ ok: false, motivo: "formato" });
    expect(lerValorBrl("")).toEqual({ ok: false, motivo: "vazio" });
    expect(lerValorBrl("abc")).toEqual({ ok: false, motivo: "formato" });
  });
});
