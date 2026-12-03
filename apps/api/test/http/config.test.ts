import { describe, expect, it } from "vitest";
import { lerConfigApi } from "../../src/http/config.js";

describe("http.config", () => {
  it("defaults_seguros_sem_exigir_servicos", () => {
    const c = lerConfigApi({});
    expect(c.origensPermitidas).toEqual([]);
    expect(c.trustProxy).toBe(1);
    expect(c.limiteRequisicoes).toBe(300);
  });

  it("boot_real_exige_variaveis_e_a_mensagem_nao_traz_valores", () => {
    expect(() => lerConfigApi({ NODE_ENV: "development" }, { exigirServicos: true })).toThrowError(
      /CLERK_SECRET_KEY/,
    );
    try {
      lerConfigApi(
        { CRM_ORIGENS_PERMITIDAS: "valor-sigiloso-xyz", CLERK_SECRET_KEY: "sk_segredo", DATABASE_URL: "x" },
        { exigirServicos: true },
      );
      expect.unreachable();
    } catch (e) {
      const m = (e as Error).message;
      expect(m).toContain("CRM_ORIGENS_PERMITIDAS");
      expect(m).not.toContain("valor-sigiloso-xyz");
      expect(m).not.toContain("sk_segredo");
    }
  });

  it("origens_viram_lista_normalizada", () => {
    const c = lerConfigApi({ CRM_ORIGENS_PERMITIDAS: "https://a.test/, http://localhost:5173" });
    expect(c.origensPermitidas).toEqual(["https://a.test", "http://localhost:5173"]);
  });
});
