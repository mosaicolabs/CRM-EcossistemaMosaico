import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienteDeRotas, landingsComUmaFix, landingsVaziasFix, renderizarNaRota, sessaoNivel } from "./ajudas-parceiro";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeEach(() => {
  clerk.estado.isSignedIn = true;
});

describe("Landings do portal", () => {
  it("landings_vazia_explica_fase_5", async () => {
    renderizarNaRota(clienteDeRotas(sessaoNivel("1_AGREGADO"), { "GET /landings": landingsVaziasFix }), "/landings");

    expect(await screen.findByText("As landings aparecem aqui quando forem publicadas.")).toBeInTheDocument();
  });

  it("landings_com_dado_mostra_acessos_pendentes", async () => {
    renderizarNaRota(clienteDeRotas(sessaoNivel("1_AGREGADO"), { "GET /landings": landingsComUmaFix }), "/landings");

    expect(await screen.findByText("Landing Exemplo")).toBeInTheDocument();
    expect(screen.getByText("[PENDENTE: chega com a Fase 5]")).toBeInTheDocument();
  });
});
