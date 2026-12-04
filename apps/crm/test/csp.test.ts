import { describe, expect, it } from "vitest";
import { hostClerk, montarCsp } from "../csp";

// chave sintética: base64("exemplo-teste-1.clerk.accounts.dev$")
const chave = `pk_test_${Buffer.from("exemplo-teste-1.clerk.accounts.dev$").toString("base64")}`;

describe("CSP do build", () => {
  it("deriva_o_host_do_clerk_da_chave_publica", () => {
    expect(hostClerk(chave)).toBe("exemplo-teste-1.clerk.accounts.dev");
  });

  it("recusa_chave_invalida", () => {
    expect(() => hostClerk("qualquer")).toThrow();
  });

  it("restringe_scripts_e_conexoes", () => {
    const csp = montarCsp(chave, "http://127.0.0.1:3000/api");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' https://exemplo-teste-1.clerk.accounts.dev");
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:3000 ws://127.0.0.1:3000 https://exemplo-teste-1.clerk.accounts.dev");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(csp).toContain("object-src 'none'");
    expect(montarCsp(chave, "https://api.exemplo.test")).toContain("connect-src 'self' https://api.exemplo.test wss://api.exemplo.test ");
  });
});
