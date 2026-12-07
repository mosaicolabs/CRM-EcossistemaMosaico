import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  IDS,
  clienteDeRotas,
  funilFix,
  leadItemFix,
  listaLeadsFix,
  localAtual,
  renderizarNaRota,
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

describe("Leads do portal", () => {
  it("leads_lista_so_entregues_com_filtros_na_url_sem_dado_pessoal", async () => {
    const cliente = clienteDeRotas(sessaoNivel("2_LISTA"), {
      "GET /leads": listaLeadsFix,
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, `/leads?periodo=30&campanhaId=${IDS.campanha}`);

    const tabela = await screen.findByRole("table", { name: "Leads entregues" });
    // A lista mostra só os entregues, e a tela diz por quê (números contam todos).
    expect(within(tabela).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText(/A lista mostra só os leads entregues/)).toBeInTheDocument();
    expect(within(tabela).getByText(leadItemFix.nome)).toBeInTheDocument();

    // A consulta leva período e campanha, e nunca nome, telefone ou e-mail.
    const chamada = vi.mocked(cliente.requisitar).mock.calls.find(([r]) => r.caminho === "/leads");
    expect(chamada?.[0].consulta).toMatchObject({ campanhaId: IDS.campanha });
    expect(Object.keys(chamada?.[0].consulta ?? {})).not.toEqual(expect.arrayContaining(["nome", "telefone", "email"]));

    // A URL da tela só tem os filtros (ids e valores fixos), nunca dado do lead.
    const local = localAtual();
    expect(local).toContain(`campanhaId=${IDS.campanha}`);
    expect(local).not.toMatch(/Pessoa|90000|example\.com|%40|@/);
  });

  it("leads_mostra_link_para_o_detalhe_pelo_id", async () => {
    const cliente = clienteDeRotas(sessaoNivel("3_STATUS"), {
      "GET /leads": listaLeadsFix,
      "GET /funil": funilFix,
    });
    renderizarNaRota(cliente, "/leads");

    const link = await screen.findByRole("link", { name: `Abrir ${leadItemFix.nome}` });
    expect(link).toHaveAttribute("href", `/leads/${IDS.lead}`);
  });
});
