import { describe, expect, it } from "vitest";
import { exigirAmbienteDoBuild, lerAmbiente } from "../src/ambiente";

describe("ambiente do portal", () => {
  it("aceita_as_duas_variaveis", () => {
    const r = lerAmbiente({ VITE_PORTAL_CLERK_PUBLISHABLE_KEY: "pk_test_abc", VITE_PORTAL_API_URL: "http://127.0.0.1:3333" });
    expect(r).toEqual({ ok: true, chavePublicaClerk: "pk_test_abc", urlApi: "http://127.0.0.1:3333" });
  });

  it("lista_as_variaveis_ausentes", () => {
    expect(lerAmbiente({ VITE_PORTAL_API_URL: "  " })).toEqual({
      ok: false,
      ausentes: ["VITE_PORTAL_CLERK_PUBLISHABLE_KEY", "VITE_PORTAL_API_URL"],
    });
  });

  it("build_recusa_sem_chave_do_portal", () => {
    expect(() => exigirAmbienteDoBuild({})).toThrow(/VITE_PORTAL_CLERK_PUBLISHABLE_KEY, VITE_PORTAL_API_URL/);
    expect(() => exigirAmbienteDoBuild({ VITE_PORTAL_CLERK_PUBLISHABLE_KEY: "pk_test_abc" })).toThrow(/VITE_PORTAL_API_URL/);
    expect(() => exigirAmbienteDoBuild({ VITE_PORTAL_CLERK_PUBLISHABLE_KEY: "pk_test_abc", VITE_PORTAL_API_URL: "nao-e-url" })).toThrow(/VITE_PORTAL_API_URL/);
  });
});
