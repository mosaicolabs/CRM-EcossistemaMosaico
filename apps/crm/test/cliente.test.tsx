import { AxiosError, type InternalAxiosRequestConfig, type AxiosResponse } from "axios";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarClienteApi, ErroApi } from "../src/api/cliente";
import { euCeo, renderizarApp } from "./ajudas";

const TOKEN = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.assinatura";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

function resposta(config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse {
  const r: AxiosResponse = { data, status, statusText: "", headers: {}, config };
  // como o adaptador real: status fora de 2xx rejeita com AxiosError
  if (status >= 400) throw new AxiosError(`status ${status}`, "ERR_BAD_RESPONSE", config, null, r);
  return r;
}

describe("cliente da API", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clerk.estado.isSignedIn = true;
  });

  it("nenhum_token_em_localStorage", async () => {
    const setLocal = vi.spyOn(Storage.prototype, "setItem");
    let cabecalho: unknown;
    const cliente = criarClienteApi({
      baseURL: "http://api.teste",
      obterToken: async () => TOKEN,
      adapter: async (config) => {
        cabecalho = config.headers.get("Authorization");
        return resposta(config, 200, euCeo);
      },
    });

    renderizarApp(cliente);
    expect(await screen.findByText("Marina Souza")).toBeInTheDocument();

    // o token chegou à API, mas nunca foi gravado em storage algum
    expect(cabecalho).toBe(`Bearer ${TOKEN}`);
    for (const [, valor] of setLocal.mock.calls) {
      expect(String(valor)).not.toMatch(/ey/);
    }
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("traduz_o_envelope_de_erro_com_request_id", async () => {
    const cliente = criarClienteApi({
      baseURL: "http://api.teste",
      obterToken: async () => TOKEN,
      adapter: async (config) => {
        const erro = { erro: { codigo: "INTERNO", mensagem: "Erro interno.", requestId: "req-777" } };
        return resposta(config, 500, erro);
      },
    });

    const falha = await cliente.buscarEu().catch((e: unknown) => e);
    expect(falha).toBeInstanceOf(ErroApi);
    expect(falha).toMatchObject({ status: 500, codigo: "INTERNO", requestId: "req-777" });
  });

  it("401_vira_erro_api_sem_efeito_colateral", async () => {
    const cliente = criarClienteApi({
      baseURL: "http://api.teste",
      obterToken: async () => TOKEN,
      adapter: async (config) => {
        const erro = { erro: { codigo: "SEM_SESSAO", mensagem: "Sem sessão.", requestId: "req-1" } };
        return resposta(config, 401, erro);
      },
    });

    await expect(cliente.buscarEu()).rejects.toMatchObject({ status: 401, requestId: "req-1" });
    expect(clerk.estado.signOut).not.toHaveBeenCalled();
  });

  it("sem_token_nao_envia_cabecalho", async () => {
    let cabecalho: unknown = "nao-definido";
    const cliente = criarClienteApi({
      baseURL: "http://api.teste",
      obterToken: async () => null,
      adapter: async (config) => {
        cabecalho = config.headers.get("Authorization");
        return resposta(config, 200, euCeo);
      },
    });
    await cliente.buscarEu();
    expect(cabecalho).toBeUndefined();
  });

  it("requisitar_monta_o_caminho_traduz_o_campo_e_aceita_204", async () => {
    const vistos: string[] = [];
    const cliente = criarClienteApi({
      baseURL: "http://api.teste",
      obterToken: async () => TOKEN,
      adapter: async (config) => {
        vistos.push(`${config.method?.toUpperCase()} ${config.url} ${JSON.stringify(config.params ?? {})}`);
        if (config.method === "delete") return resposta(config, 204, "");
        const erro = { erro: { codigo: "VALIDACAO", mensagem: "Dados inválidos.", requestId: "req-2", detalhes: { campo: "contas" } } };
        return resposta(config, 400, erro);
      },
    });

    await expect(cliente.requisitar({ metodo: "DELETE", caminho: "/catalogo/contas/abc" })).resolves.toBeUndefined();
    const falha = await cliente
      .requisitar({ metodo: "PATCH", caminho: "/usuarios/abc/contas", corpo: { contas: [] }, consulta: { limite: 5 } })
      .catch((e: unknown) => e);
    expect(falha).toMatchObject({ status: 400, codigo: "VALIDACAO", campo: "contas" });
    expect(vistos).toEqual(["DELETE /api/crm/v1/catalogo/contas/abc {}", 'PATCH /api/crm/v1/usuarios/abc/contas {"limite":5}']);
  });
});
