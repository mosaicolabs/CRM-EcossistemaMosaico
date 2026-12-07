import { screen } from "@testing-library/react";
import type { AxiosHeaders, InternalAxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarClientePortal } from "../src/api/cliente";
import { clienteFalso, erroApi, renderizarPortal } from "./ajudas";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true as boolean, signOut: vi.fn(), getToken: vi.fn() },
}));
const capturado = vi.hoisted(() => ({ autorizacao: "", url: "" }));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeEach(() => {
  clerk.estado.isSignedIn = true;
  clerk.estado.signOut = vi.fn();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

/** Adaptador do Axios que responde sem rede e guarda o que a requisição levou. */
async function adaptadorFalso(config: InternalAxiosRequestConfig) {
  capturado.autorizacao = String((config.headers as AxiosHeaders).get("Authorization") ?? "");
  capturado.url = config.url ?? "";
  return {
    data: { contaId: "00000000-0000-4000-8000-000000000001", nomeConta: "Parceiro Exemplo", nivel: "1_AGREGADO" },
    status: 200,
    statusText: "OK",
    headers: {},
    config,
  };
}

describe("sessão do portal", () => {
  it("sem_conta_de_portal_mostra_sem_acesso", async () => {
    renderizarPortal(clienteFalso(vi.fn().mockRejectedValue(erroApi(403, "SEM_PERMISSAO", "req-403"))));

    expect(await screen.findByText(/\[PENDENTE: contato da Mosaico\]/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
    // Nada de cadastro: sem botão nem link que crie conta.
    expect(screen.queryByRole("button", { name: /cadastr|criar|registr/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /cadastr|criar|registr/i })).not.toBeInTheDocument();
  });

  it("token_so_em_memoria", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const cliente = criarClientePortal({
      baseURL: "http://127.0.0.1:3333",
      obterToken: async () => "token-de-teste-em-memoria",
      adapter: adaptadorFalso,
    });

    await cliente.buscarSessao();

    expect(capturado.autorizacao).toBe("Bearer token-de-teste-em-memoria");
    expect(setItem).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    setItem.mockRestore();
  });

  it("sessao_chama_so_o_endpoint_do_portal", async () => {
    const cliente = criarClientePortal({
      baseURL: "http://127.0.0.1:3333",
      obterToken: async () => "t",
      adapter: adaptadorFalso,
    });

    const sessao = await cliente.buscarSessao();

    expect(capturado.url).toBe("/api/portal/v1/sessao");
    expect(sessao).toEqual({ contaId: "00000000-0000-4000-8000-000000000001", nomeConta: "Parceiro Exemplo", nivel: "1_AGREGADO" });
  });
});
