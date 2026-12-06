import { describe, expect, it, vi } from "vitest";
import { IdentidadeClerk } from "../../src/modules/acesso/index.js";

function criar(extra: { sessoes?: string[]; jaVinculado?: boolean; verificar?: () => Promise<{ sub?: string; exp?: number }> } = {}) {
  const revogadas: string[] = [];
  const convites: unknown[] = [];
  const getUser = vi.fn(async () => ({
    primaryEmailAddressId: "e2",
    emailAddresses: [
      { id: "e1", emailAddress: "outro@exemplo.test", verification: { status: "verified" } },
      { id: "e2", emailAddress: "Principal@Exemplo.test", verification: { status: "verified" } },
    ],
  }));
  const paginas = [...(extra.sessoes ?? [])];
  const cliente = {
    users: { getUser },
    sessions: {
      getSessionList: vi.fn(async () => {
        const data = paginas.splice(0, 2).map((id) => ({ id }));
        return { data, totalCount: data.length };
      }),
      revokeSession: vi.fn(async (id: string) => {
        revogadas.push(id);
      }),
    },
    invitations: {
      createInvitation: vi.fn(async (p: unknown) => {
        convites.push(p);
      }),
    },
  };
  const verificar = vi.fn(extra.verificar ?? (async () => ({ sub: "user_1", exp: 1_796_400_000 })));
  const identidade = new IdentidadeClerk({
    cliente: cliente as never,
    chaveSecreta: "sk_test_falsa",
    origensPermitidas: ["https://crm.exemplo.test"],
    verificar: verificar as never,
    jaVinculado: extra.jaVinculado === undefined ? undefined : async () => extra.jaVinculado!,
  });
  return { identidade, cliente, getUser, verificar, revogadas, convites };
}

describe("identidade-clerk", () => {
  it("construtor_recusa_lista_de_origens_vazia", () => {
    expect(
      () => new IdentidadeClerk({ cliente: {} as never, chaveSecreta: "sk", origensPermitidas: [] }),
    ).toThrowError(/origem/);
  });

  it("verifica_com_authorizedParties_e_chave_e_busca_email_verificado_primario", async () => {
    const { identidade, verificar } = criar();
    const r = await identidade.verificarToken("tok");
    expect(r).toEqual({ ok: true, valor: { idExterno: "user_1", emailVerificado: "Principal@Exemplo.test", expiraEm: new Date(1_796_400_000_000) } });
    expect(verificar).toHaveBeenCalledWith("tok", {
      authorizedParties: ["https://crm.exemplo.test"],
      secretKey: "sk_test_falsa",
    });
  });

  it("token_sem_exp_recusado", async () => {
    for (const exp of [undefined, Number.NaN, 0, -5]) {
      const { identidade, getUser } = criar({ verificar: async () => ({ sub: "user_1", ...(exp === undefined ? {} : { exp }) }) });
      const r = await identidade.verificarToken("tok");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("SEM_SESSAO");
      expect(getUser).not.toHaveBeenCalled();
    }
  });

  it("repete_requisicao_do_mesmo_usuario_nao_chama_o_clerk_de_novo_dentro_do_ttl", async () => {
    let agora = 1_000;
    const { cliente, verificar } = criar();
    const identidade = new IdentidadeClerk({
      cliente: cliente as never,
      chaveSecreta: "sk_test_falsa",
      origensPermitidas: ["https://crm.exemplo.test"],
      verificar: verificar as never,
      ttlEmailMs: 60_000,
      agoraMs: () => agora,
    });
    const a = await identidade.verificarToken("tok");
    const b = await identidade.verificarToken("tok");
    expect(a).toEqual(b);
    expect(cliente.users.getUser).toHaveBeenCalledTimes(1);
    agora += 60_001;
    await identidade.verificarToken("tok");
    expect(cliente.users.getUser).toHaveBeenCalledTimes(2);
  });

  it("nao_busca_email_se_o_usuario_ja_esta_vinculado", async () => {
    const { identidade, getUser } = criar({ jaVinculado: true });
    const r = await identidade.verificarToken("tok");
    expect(r).toEqual({ ok: true, valor: { idExterno: "user_1", emailVerificado: null, expiraEm: new Date(1_796_400_000_000) } });
    expect(getUser).not.toHaveBeenCalled();
  });

  it("email_nao_verificado_vira_null", async () => {
    const { identidade, getUser } = criar();
    getUser.mockResolvedValueOnce({
      primaryEmailAddressId: "e1",
      emailAddresses: [{ id: "e1", emailAddress: "a@b.test", verification: { status: "unverified" } }] as never,
    } as never);
    const r = await identidade.verificarToken("tok");
    expect(r).toEqual({ ok: true, valor: { idExterno: "user_1", emailVerificado: null, expiraEm: new Date(1_796_400_000_000) } });
  });

  it("token_recusado_pelo_clerk_vira_SEM_SESSAO", async () => {
    const { identidade } = criar({
      verificar: async () => {
        throw new Error("assinatura ruim");
      },
    });
    const r = await identidade.verificarToken("tok");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("SEM_SESSAO");
  });

  /** Mesmo formato do `TokenVerificationError` do `@clerk/backend` (name + reason). */
  const erroDoClerk = (reason: string) =>
    Object.assign(new Error("mensagem do provedor"), { name: "TokenVerificationError", reason });

  it.each(["token-expired", "token-invalid-signature", "token-invalid", "jwk-kid-mismatch"])(
    "token_invalido_ou_expirado_continua_SEM_SESSAO (%s)",
    async (reason) => {
      const { identidade } = criar({
        verificar: async () => {
          throw erroDoClerk(reason);
        },
      });
      const r = await identidade.verificarToken("tok");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("SEM_SESSAO");
    },
  );

  it.each(["jwk-remote-failed-to-load", "jwk-failed-to-resolve", "secret-key-invalid"])(
    "clerk_sem_conseguir_verificar_vira_INDISPONIVEL (%s)",
    async (reason) => {
      const { identidade, getUser } = criar({
        verificar: async () => {
          throw erroDoClerk(reason);
        },
      });
      const r = await identidade.verificarToken("tok");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("INDISPONIVEL");
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it("falha_de_rede_ao_buscar_o_jwks_vira_INDISPONIVEL", async () => {
    // O fetch do Node lança TypeError("fetch failed") com a causa de rede em `cause`.
    const semRede = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
    });
    const { identidade } = criar({
      verificar: async () => {
        throw semRede;
      },
    });
    const r = await identidade.verificarToken("tok");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("INDISPONIVEL");
  });

  it("falha_ao_consultar_o_vinculo_no_banco_vira_INDISPONIVEL_sem_culpar_o_provedor", async () => {
    const getUser = vi.fn();
    const comBancoFora = new IdentidadeClerk({
      cliente: { users: { getUser } } as never,
      chaveSecreta: "sk_test_falsa",
      origensPermitidas: ["https://crm.exemplo.test"],
      verificar: (async () => ({ sub: "user_1", exp: 1_796_400_000 })) as never,
      jaVinculado: async () => {
        throw new Error("banco fora");
      },
    });
    const r = await comBancoFora.verificarToken("tok");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe("INDISPONIVEL");
      expect(r.erro.mensagem).not.toMatch(/provedor/i);
    }
    expect(getUser).not.toHaveBeenCalled();
  });

  it("falha_ao_buscar_usuario_vira_INDISPONIVEL", async () => {
    const { identidade, getUser } = criar();
    getUser.mockRejectedValueOnce(new Error("rede"));
    const r = await identidade.verificarToken("tok");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("INDISPONIVEL");
  });

  it("convidar_usa_a_api_de_convites_de_forma_idempotente", async () => {
    const { identidade, convites } = criar();
    await identidade.convidar("novo@exemplo.test");
    expect(convites).toEqual([{ emailAddress: "novo@exemplo.test", ignoreExisting: true }]);
  });

  it("revogar_sessoes_revoga_todas_as_ativas_em_paginas", async () => {
    const { identidade, revogadas, cliente } = criar({ sessoes: ["s1", "s2", "s3"] });
    await identidade.revogarSessoes("user_1");
    expect(revogadas).toEqual(["s1", "s2", "s3"]);
    expect(cliente.sessions.getSessionList).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", status: "active" }),
    );
  });
});
