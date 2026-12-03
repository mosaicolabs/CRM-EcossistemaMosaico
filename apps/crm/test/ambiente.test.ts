import { describe, expect, it } from "vitest";
import { lerAmbiente } from "../src/ambiente";

describe("ambiente", () => {
  it("aceita_as_duas_variaveis", () => {
    const r = lerAmbiente({ VITE_CLERK_PUBLISHABLE_KEY: "pk_test_abc", VITE_API_URL: "http://127.0.0.1:3000" });
    expect(r).toEqual({ ok: true, chavePublicaClerk: "pk_test_abc", urlApi: "http://127.0.0.1:3000" });
  });

  it("lista_as_variaveis_ausentes", () => {
    const r = lerAmbiente({ VITE_API_URL: "  " });
    expect(r).toEqual({ ok: false, ausentes: ["VITE_CLERK_PUBLISHABLE_KEY", "VITE_API_URL"] });
  });
});
