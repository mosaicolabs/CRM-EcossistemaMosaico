import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienteFalso, renderizarPortal, sessaoNivel } from "./ajudas";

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

async function linksDoMenu(): Promise<string[]> {
  const menu = await screen.findByRole("navigation", { name: "Menu do portal" });
  return within(menu)
    .getAllByRole("link")
    .map((a) => a.textContent ?? "");
}

describe("casca do portal", () => {
  it("menu_nivel1_sem_leads", async () => {
    renderizarPortal(clienteFalso(vi.fn().mockResolvedValue(sessaoNivel("1_AGREGADO"))));

    const nomes = await linksDoMenu();
    expect(nomes).toEqual(["Início", "Funil", "Vendas", "Landings", "Avisos"]);
    expect(nomes).not.toContain("Leads");
  });

  it("menu_nivel2_e_nivel3_com_leads", async () => {
    renderizarPortal(clienteFalso(vi.fn().mockResolvedValue(sessaoNivel("2_LISTA"))));
    expect(await linksDoMenu()).toEqual(["Início", "Funil", "Leads", "Vendas", "Landings", "Avisos"]);
  });

  it("menu_nivel3_com_leads", async () => {
    renderizarPortal(clienteFalso(vi.fn().mockResolvedValue(sessaoNivel("3_STATUS"))));
    expect(await linksDoMenu()).toEqual(["Início", "Funil", "Leads", "Vendas", "Landings", "Avisos"]);
  });

  it("nivel1_nao_abre_a_rota_de_leads", async () => {
    renderizarPortal(clienteFalso(vi.fn().mockResolvedValue(sessaoNivel("1_AGREGADO"))), "/leads");

    expect(await screen.findByText("Página não encontrada")).toBeInTheDocument();
    expect(screen.queryByText("[PENDENTE: tela do portal (Tarefa G)]")).not.toBeInTheDocument();
  });

  it("sem_sessao_do_clerk_mostra_entrar_sem_cadastro", () => {
    clerk.estado.isSignedIn = false;
    const buscarSessao = vi.fn();
    renderizarPortal(clienteFalso(buscarSessao));

    expect(screen.getByTestId("clerk-entrar")).toBeInTheDocument();
    expect(buscarSessao).not.toHaveBeenCalled();
  });
});
