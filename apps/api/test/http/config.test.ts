import { describe, expect, it } from "vitest";
import { lerConfigApi } from "../../src/http/config.js";

describe("http.config", () => {
  it("defaults_seguros_sem_exigir_servicos", () => {
    const c = lerConfigApi({});
    expect(c.origensPermitidas).toEqual([]);
    // Padrão: o X-Forwarded-For só conta vindo de loopback ou de rede privada (proxy local/Tunnel).
    expect(c.trustProxy).toEqual(["loopback", "uniquelocal"]);
    expect(c.limiteRequisicoes).toBe(300);
    expect(c.origensPublicas).toEqual([]);
    expect(c.publico).toEqual({ limitePorIp: 10, limitePorChave: 300, janelaMs: 600_000 });
  });

  it("segredo_do_limite_e_obrigatorio_em_producao_no_boot_real_e_fixo_de_desenvolvimento_fora_dela", () => {
    const base = { CLERK_SECRET_KEY: "sk_x", DATABASE_URL: "postgresql://u:p@h/d", CRM_ORIGENS_PERMITIDAS: "https://crm.exemplo.test" };
    expect(() => lerConfigApi({ ...base, NODE_ENV: "production" }, { exigirServicos: true })).toThrowError(/CRM_LIMITE_SEGREDO/);
    expect(() => lerConfigApi({ ...base, NODE_ENV: "production", CRM_LIMITE_SEGREDO: "curto" }, { exigirServicos: true })).toThrowError(
      /CRM_LIMITE_SEGREDO/,
    );
    const segredo = "x".repeat(32);
    const prod = lerConfigApi({ ...base, NODE_ENV: "production", CRM_LIMITE_SEGREDO: segredo }, { exigirServicos: true });
    expect(prod.limiteSegredo).toBe(segredo);
    for (const ambiente of ["development", "test"]) {
      const c = lerConfigApi({ ...base, NODE_ENV: ambiente }, { exigirServicos: true });
      expect(c.limiteSegredo.length).toBeGreaterThanOrEqual(16);
    }
    try {
      lerConfigApi({ ...base, NODE_ENV: "production", CRM_LIMITE_SEGREDO: "curto-demais" }, { exigirServicos: true });
    } catch (e) {
      expect((e as Error).message).not.toContain("curto-demais");
    }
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

  it("sem_NODE_ENV_o_padrao_e_production_e_nunca_development", () => {
    expect(lerConfigApi({}).ambiente).toBe("production");
    expect(lerConfigApi({ NODE_ENV: "development" }).ambiente).toBe("development");
  });

  it("log_level_validado_com_padrao_info", () => {
    expect(lerConfigApi({}).nivelLog).toBe("info");
    expect(lerConfigApi({ LOG_LEVEL: "debug" }).nivelLog).toBe("debug");
    expect(() => lerConfigApi({ LOG_LEVEL: "tagarela" })).toThrowError(/LOG_LEVEL/);
  });

  it("boot_real_exige_ao_menos_uma_origem_permitida", () => {
    const base = { NODE_ENV: "development", CLERK_SECRET_KEY: "sk_x", DATABASE_URL: "postgresql://u:p@h/d" };
    expect(() => lerConfigApi(base, { exigirServicos: true })).toThrowError(/CRM_ORIGENS_PERMITIDAS/);
    expect(() => lerConfigApi({ ...base, CRM_ORIGENS_PERMITIDAS: " , " }, { exigirServicos: true })).toThrowError(
      /CRM_ORIGENS_PERMITIDAS/,
    );
    const ok = lerConfigApi(
      { ...base, CRM_ORIGENS_PERMITIDAS: "https://crm.exemplo.test" },
      { exigirServicos: true },
    );
    expect(ok.origensPermitidas).toEqual(["https://crm.exemplo.test"]);
  });

  it("origens_viram_lista_normalizada", () => {
    const c = lerConfigApi({ CRM_ORIGENS_PERMITIDAS: "https://a.test/, http://localhost:5173" });
    expect(c.origensPermitidas).toEqual(["https://a.test", "http://localhost:5173"]);
  });

  it("trust_proxy_aceita_lista_de_proxies_e_recusa_saltos_em_producao", () => {
    expect(lerConfigApi({ CRM_TRUST_PROXY: "10.0.0.0/8, 172.18.0.2 ,loopback" }).trustProxy).toEqual([
      "10.0.0.0/8",
      "172.18.0.2",
      "loopback",
    ]);
    expect(lerConfigApi({ CRM_TRUST_PROXY: "0" }).trustProxy).toBe(0);
    expect(lerConfigApi({ NODE_ENV: "development", CRM_TRUST_PROXY: "1" }).trustProxy).toBe(1);
    expect(() => lerConfigApi({ NODE_ENV: "production", CRM_TRUST_PROXY: "1" })).toThrowError(/CRM_TRUST_PROXY/);
    expect(lerConfigApi({ NODE_ENV: "production", CRM_TRUST_PROXY: "0" }).trustProxy).toBe(0);
    for (const ruim of ["qualquer-coisa", "10.0.0.0/99", "999.1.1.1", "true"]) {
      expect(() => lerConfigApi({ CRM_TRUST_PROXY: ruim }), ruim).toThrowError(/CRM_TRUST_PROXY/);
    }
  });

  it("origens_publicas_e_limites_da_porta_publica", () => {
    const c = lerConfigApi({
      CRM_ORIGENS_PUBLICAS: "https://site.exemplo.test/, http://127.0.0.1:5180",
      CRM_PUBLICO_LIMITE_IP: "5",
      CRM_PUBLICO_LIMITE_CHAVE: "50",
      CRM_PUBLICO_JANELA_MS: "60000",
    });
    expect(c.origensPublicas).toEqual(["https://site.exemplo.test", "http://127.0.0.1:5180"]);
    expect(c.publico).toEqual({ limitePorIp: 5, limitePorChave: 50, janelaMs: 60_000 });
    expect(() => lerConfigApi({ CRM_ORIGENS_PUBLICAS: "*" })).toThrowError(/CRM_ORIGENS_PUBLICAS/);
  });
});

describe("http.config.portal", () => {
  it("portal_opcional_mas_com_chave_exige_origens_e_nao_vaza_valores", () => {
    // Sem a chave, o portal fica desligado e a configuração sobe igual.
    expect(lerConfigApi({}).portal).toBeUndefined();
    const com = lerConfigApi({
      CRM_PORTAL_CLERK_SECRET_KEY: "sk_portal_segredo",
      CRM_PORTAL_ORIGENS_PERMITIDAS: "https://portal.exemplo.test",
      CRM_PORTAL_URL_PUBLICA: "https://portal.exemplo.test",
    });
    expect(com.portal).toEqual({ clerkSecretKey: "sk_portal_segredo", origensPermitidas: ["https://portal.exemplo.test"] });
    expect(com.portalUrlPublica).toBe("https://portal.exemplo.test");
    try {
      lerConfigApi({ CRM_PORTAL_CLERK_SECRET_KEY: "sk_portal_segredo" });
      expect.unreachable();
    } catch (e) {
      const m = (e as Error).message;
      expect(m).toContain("CRM_PORTAL_ORIGENS_PERMITIDAS");
      expect(m).not.toContain("sk_portal_segredo");
    }
  });

  it("config_resend_sem_chave_recusa_subir", () => {
    // Padrão: e-mail falso, sem chave nem remetente exigidos.
    expect(lerConfigApi({}).email).toEqual({ provedor: "falso" });
    // Resend sem chave ou sem remetente: a configuração recusa, citando só os nomes.
    try {
      lerConfigApi({ CRM_EMAIL_PROVEDOR: "resend", CRM_EMAIL_REMETENTE: "Mosaico <nao-responda@exemplo.test>" });
      expect.unreachable();
    } catch (e) {
      const m = (e as Error).message;
      expect(m).toContain("RESEND_API_KEY");
      expect(m).not.toContain("nao-responda@exemplo.test");
    }
    try {
      lerConfigApi({ CRM_EMAIL_PROVEDOR: "resend", RESEND_API_KEY: "re_segredo_de_teste" });
      expect.unreachable();
    } catch (e) {
      const m = (e as Error).message;
      expect(m).toContain("CRM_EMAIL_REMETENTE");
      expect(m).not.toContain("re_segredo_de_teste");
    }
    const com = lerConfigApi({
      CRM_EMAIL_PROVEDOR: "resend",
      RESEND_API_KEY: "re_segredo_de_teste",
      CRM_EMAIL_REMETENTE: "Mosaico <nao-responda@exemplo.test>",
    });
    expect(com.email).toEqual({ provedor: "resend", chave: "re_segredo_de_teste", remetente: "Mosaico <nao-responda@exemplo.test>" });
  });
});
