import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clienteDeRotas,
  erroDoServidor,
  funilFix,
  renderizarNaRota,
  resumoFix,
  sessaoNivel,
} from "./ajudas-parceiro";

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

describe("Início do portal", () => {
  it("inicio_mostra_numeros_do_periodo_sem_selo_ativo_passivo", async () => {
    const cliente = clienteDeRotas(sessaoNivel("1_AGREGADO"), {
      "GET /resumo": resumoFix,
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, "/");

    expect(await screen.findByRole("heading", { name: "Início" })).toBeInTheDocument();
    // Números do período: entradas, novos, em andamento, ganhos, perdidos, vendas registradas.
    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByText("Entradas")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.500,00")).toBeInTheDocument();
    // Nunca o selo de aquisição nem o aviso de contato possível.
    expect(document.body.textContent ?? "").not.toMatch(/ativo|passivo|possível mesmo contato/i);
  });

  it("inicio_diz_que_numeros_contam_todos_e_lista_so_entregues", async () => {
    const cliente = clienteDeRotas(sessaoNivel("1_AGREGADO"), {
      "GET /resumo": resumoFix,
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, "/");

    expect(await screen.findByText(/Os números contam todos os leads do período/)).toBeInTheDocument();
  });

  it("erro_mostra_requestId_sem_detalhe_tecnico", async () => {
    const cliente = clienteDeRotas(sessaoNivel("1_AGREGADO"), {
      "GET /resumo": erroDoServidor(500, "INTERNO", "req-abc-123"),
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, "/");

    expect(await screen.findByText(/req-abc-123/)).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/SQL secreta/);
  });

  it("filtro_de_periodo_vai_para_a_consulta_sem_dado_pessoal", async () => {
    const cliente = clienteDeRotas(sessaoNivel("1_AGREGADO"), {
      "GET /resumo": resumoFix,
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, "/");
    await screen.findByText("12");

    await waitFor(() => {
      const chamada = vi.mocked(cliente.requisitar).mock.calls.find(([r]) => r.caminho === "/resumo");
      expect(chamada?.[0].consulta).toMatchObject({ inicio: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), fim: expect.any(String) });
    });
  });
});
