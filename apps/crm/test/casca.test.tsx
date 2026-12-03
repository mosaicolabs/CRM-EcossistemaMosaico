import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienteFalso, erroApi, euCeo, renderizarApp } from "./ajudas";

const clerk = vi.hoisted(() => ({
  estado: {
    isLoaded: true,
    isSignedIn: true as boolean,
    signOut: vi.fn(),
    getToken: vi.fn(),
  },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeEach(() => {
  clerk.estado.isLoaded = true;
  clerk.estado.isSignedIn = true;
  clerk.estado.signOut = vi.fn();
});

describe("casca do app", () => {
  it("sem_sessao_mostra_entrar", () => {
    clerk.estado.isSignedIn = false;
    const buscarEu = vi.fn();
    renderizarApp(clienteFalso(buscarEu));

    expect(screen.getByTestId("clerk-entrar")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Mosaico" })).toHaveAttribute("src", "/brand/mosaico-logo.svg");
    expect(buscarEu).not.toHaveBeenCalled();
  });

  it("com_perfil_mostra_nome_e_perfil", async () => {
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo)));

    const topo = await screen.findByRole("banner");
    expect(within(topo).getByText("Marina Souza")).toBeInTheDocument();
    expect(within(topo).getByText("CEO")).toBeInTheDocument();
    const lateral = screen.getByRole("complementary");
    expect(within(lateral).getByRole("img", { name: "Mosaico" })).toHaveAttribute("src", "/brand/mosaico-logo.svg");
    const menu = within(lateral).getByRole("navigation", { name: "Menu principal" });
    expect(within(menu).getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
  });

  it("403_mostra_sem_acesso", async () => {
    renderizarApp(clienteFalso(vi.fn().mockRejectedValue(erroApi(403, "SEM_PERMISSAO", "req-403"))));

    expect(
      await screen.findByText("Seu acesso ainda não foi liberado. Fale com o administrador da Mosaico."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Menu principal" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
  });

  it("erro_5xx_mostra_request_id", async () => {
    renderizarApp(clienteFalso(vi.fn().mockRejectedValue(erroApi(503, "INDISPONIVEL", "req-abc-123"))));

    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByText(/req-abc-123/)).toBeInTheDocument();
    expect(within(alerta).getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
  });

  it("401_encerra_a_sessao_e_volta_ao_login", async () => {
    renderizarApp(clienteFalso(vi.fn().mockRejectedValue(erroApi(401, "SEM_SESSAO", "req-401"))));

    await waitFor(() => expect(clerk.estado.signOut).toHaveBeenCalledTimes(1));
  });
});
