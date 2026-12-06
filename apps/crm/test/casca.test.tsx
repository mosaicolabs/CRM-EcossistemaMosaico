import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
    // Cabeçalho da sidebar: símbolo oficial (decorativo) + texto "CRM Operação".
    const lateral = screen.getByRole("navigation", { name: "Menu principal" }).closest("[data-slot=sidebar]") as HTMLElement;
    expect(lateral.querySelector("img")).toHaveAttribute("src", "/brand/mosaico-icon_bg.svg");
    expect(within(lateral).getByText("CRM Operação")).toBeInTheDocument();
    const menu = within(lateral).getByRole("navigation", { name: "Menu principal" });
    // A rota inicial resolve depois do perfil: sob carga do turbo, espera o link ficar ativo.
    await waitFor(() => expect(within(menu).getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page"));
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

  it("401_com_sessao_clerk_ativa_mostra_erro_e_nao_sai_sozinho", async () => {
    renderizarApp(clienteFalso(vi.fn().mockRejectedValue(erroApi(401, "SEM_SESSAO", "req-401"))));

    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByText("A API não aceitou sua sessão.")).toBeInTheDocument();
    // O código da ocorrência é só para falha do servidor (5xx), não para 401.
    expect(within(alerta).queryByText(/req-401/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("clerk-entrar")).not.toBeInTheDocument();
    expect(clerk.estado.signOut).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(clerk.estado.signOut).toHaveBeenCalledTimes(1);
  });

  it("401_com_clerk_sem_sessao_vai_para_entrar", () => {
    clerk.estado.isSignedIn = false;
    const buscarEu = vi.fn().mockRejectedValue(erroApi(401, "SEM_SESSAO", "req-401"));
    renderizarApp(clienteFalso(buscarEu));

    expect(screen.getByTestId("clerk-entrar")).toBeInTheDocument();
    expect(clerk.estado.signOut).not.toHaveBeenCalled();
  });
});
