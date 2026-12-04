import type { IncomingMessage } from "node:http";
import { criarEvento, RelogioFixo, type EventoDeDominio } from "@mosaico-crm/kernel";
import express from "express";
import { describe, expect, it } from "vitest";
import { criarChaveDoIp, ipDoUpgrade } from "../../src/http/ip-do-upgrade.js";
import { combinarManipuladores } from "../../src/infra/outbox/combinar-manipuladores.js";
import { IdentidadeClerk } from "../../src/modules/acesso/index.js";
import { lerSinal } from "../../src/modules/notificacoes/index.js";

const req = (remoto: string, xff?: string) =>
  ({ socket: { remoteAddress: remoto }, headers: xff ? { "x-forwarded-for": xff } : {} }) as unknown as IncomingMessage;

describe("notificacoes.infra (tempo real)", () => {
  it("usuario_desativado_roda_todos_os_manipuladores_mesmo_com_falha", async () => {
    const chamados: string[] = [];
    const combinados = combinarManipuladores(
      { UsuarioDesativado: async () => { chamados.push("acesso"); throw new Error("clerk fora"); } },
      { UsuarioDesativado: async () => { chamados.push("notificacoes"); } },
      { Outro: async () => { chamados.push("outro"); } },
    );
    const evento: EventoDeDominio = criarEvento("UsuarioDesativado", {}, new RelogioFixo(new Date()));
    await expect(combinados["UsuarioDesativado"]!(evento)).rejects.toThrow("clerk fora");
    expect(chamados).toEqual(["acesso", "notificacoes"]);
    expect(Object.keys(combinados).sort()).toEqual(["Outro", "UsuarioDesativado"]);
  });

  it("ip_do_upgrade_so_confia_no_forwarded_de_proxy_confiavel", () => {
    const app = express();
    app.set("trust proxy", ["loopback"]);
    const chave = criarChaveDoIp(app);
    expect(chave(req("127.0.0.1", "203.0.113.9"))).toBe("203.0.113.9");
    // Conexão direta de fora: o cabeçalho forjado é ignorado.
    expect(chave(req("198.51.100.7", "203.0.113.9"))).toBe("198.51.100.7");
    // IPv6 agrupado por /64.
    expect(chave(req("127.0.0.1", "2001:db8:1:2::5"))).toBe(chave(req("127.0.0.1", "2001:db8:1:2::99")));
    expect(ipDoUpgrade(req("10.0.0.1"), () => true)).toBe("10.0.0.1");
  });

  it("sinal_do_notify_so_aceita_ids_e_tipo", () => {
    const id = "6f1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";
    expect(lerSinal(JSON.stringify({ usuarioId: id, tipo: "aviso", id }))).toEqual({ usuarioId: id, tipo: "aviso", id });
    expect(lerSinal(JSON.stringify({ usuarioId: id, tipo: "aviso", id, email: "x" }))).toBeNull();
    expect(lerSinal(JSON.stringify({ usuarioId: "x", tipo: "aviso", id }))).toBeNull();
    expect(lerSinal(JSON.stringify({ usuarioId: id, tipo: "comando", id }))).toBeNull();
    expect(lerSinal("nao json")).toBeNull();
    expect(lerSinal(undefined)).toBeNull();
  });

  it("identidade_clerk_devolve_a_expiracao_do_token", async () => {
    const identidade = new IdentidadeClerk({
      cliente: {} as never,
      chaveSecreta: "sk_test_x",
      origensPermitidas: ["https://crm.exemplo.test"],
      verificar: async () => ({ sub: "user_1", exp: 1_796_400_000 }),
      jaVinculado: async () => true,
    });
    const r = await identidade.verificarToken("t");
    expect(r).toEqual({ ok: true, valor: { idExterno: "user_1", emailVerificado: null, expiraEm: new Date(1_796_400_000_000) } });
  });
});
