import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { INTERVALO_AVISOS_MS } from "../src/api/avisos";
import { IDS, avisosFix, clienteDeRotas, renderizarNaRota, sessaoNivel } from "./ajudas-parceiro";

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

describe("Avisos do portal", () => {
  it("avisos_consulta_a_cada_60s_e_marca_lido", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      expect(INTERVALO_AVISOS_MS).toBe(60_000);

      const cliente = clienteDeRotas(sessaoNivel("1_AGREGADO"), {
        "GET /avisos": avisosFix,
        [`POST /avisos/${IDS.aviso}/lido`]: { ...avisosFix.itens[0], lidoEm: "2026-12-07T12:00:00.000Z" },
      });
      renderizarNaRota(cliente, "/avisos");

      expect(await screen.findByText("Lead novo")).toBeInTheDocument();
      const chamadasAvisos = () => vi.mocked(cliente.requisitar).mock.calls.filter(([r]) => r.caminho === "/avisos").length;
      const antes = chamadasAvisos();

      // Sem ação do usuário, a lista se atualiza a cada 60 s.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(INTERVALO_AVISOS_MS);
      });
      await waitFor(() => expect(chamadasAvisos()).toBeGreaterThan(antes));

      // Marcar como lido chama a rota do aviso (e o id vem da lista, não de texto).
      screen.getByRole("button", { name: "Marcar como lido" }).click();
      await waitFor(() =>
        expect(vi.mocked(cliente.requisitar)).toHaveBeenCalledWith(
          expect.objectContaining({ metodo: "POST", caminho: `/avisos/${IDS.aviso}/lido` }),
        ),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
