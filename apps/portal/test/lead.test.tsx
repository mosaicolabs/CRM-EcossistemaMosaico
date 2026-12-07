import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClientePortalProvider } from "../src/api/contexto";
import { AcoesLead, type EtapaDoFunil } from "../src/componentes/acoes-lead";
import {
  IDS,
  clienteDeRotas,
  etapasFunilFix,
  leadDetalheFix,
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

const ETAPAS: EtapaDoFunil[] = etapasFunilFix;

/** Renderiza só as ações, com um cliente falso que aceita as duas ações do nível 3. */
function renderizarAcoes(etapas: EtapaDoFunil[] = ETAPAS) {
  const cliente = clienteDeRotas(sessaoNivel("3_STATUS"), {
    [`POST /leads/${IDS.lead}/etapa`]: { leadId: IDS.lead, etapaId: IDS.etapaPerdido, categoria: "PERDIDO", estado: "PERDIDO" },
    [`POST /leads/${IDS.lead}/venda`]: { leadId: IDS.lead, vendaId: IDS.venda, valorCentavos: 123456 },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ClientePortalProvider cliente={cliente}>
        <AcoesLead leadId={IDS.lead} etapaAtualId={IDS.etapaContato} etapas={etapas} />
      </ClientePortalProvider>
    </QueryClientProvider>,
  );
  return cliente;
}

describe("Lead do portal", () => {
  it("lead_nivel2_sem_acoes", async () => {
    const cliente = clienteDeRotas(sessaoNivel("2_LISTA"), {
      [`GET /leads/${IDS.lead}`]: leadDetalheFix,
    });
    renderizarNaRota(cliente, `/leads/${IDS.lead}`);

    expect(await screen.findByRole("heading", { name: "Lead" })).toBeInTheDocument();
    expect(screen.getByText("Pessoa Exemplo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mover etapa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar venda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("lead_respostas_nao_mostram_chave_tecnica", async () => {
    const cliente = clienteDeRotas(sessaoNivel("2_LISTA"), {
      [`GET /leads/${IDS.lead}`]: leadDetalheFix,
    });
    renderizarNaRota(cliente, `/leads/${IDS.lead}`);

    expect(await screen.findByText("Cidade Exemplo")).toBeInTheDocument();
    expect(screen.getByText("[PENDENTE: rótulo do campo]")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\bcidade\b/);
  });

  it("lead_nivel3_move_etapa_e_vendeu_pede_valor", async () => {
    const cliente = renderizarAcoes();

    // Perder exige motivo: sem ele, a tela avisa e não chama a API.
    fireEvent.change(screen.getByRole("combobox", { name: "Nova etapa" }), { target: { value: IDS.etapaPerdido } });
    fireEvent.click(screen.getByRole("button", { name: "Mover etapa" }));
    expect(await screen.findByText("Informe o motivo da perda.")).toBeInTheDocument();
    expect(cliente.requisitar).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox", { name: "Motivo da perda" }), { target: { value: "Sem orçamento agora" } });
    fireEvent.click(screen.getByRole("button", { name: "Mover etapa" }));
    await waitFor(() =>
      expect(vi.mocked(cliente.requisitar)).toHaveBeenCalledWith(
        expect.objectContaining({
          metodo: "POST",
          caminho: `/leads/${IDS.lead}/etapa`,
          corpo: { etapaId: IDS.etapaPerdido, motivoPerda: "Sem orçamento agora" },
        }),
      ),
    );

    // Vendeu: o valor em BRL vira centavos inteiros (1.234,56 → 123456).
    fireEvent.change(screen.getByLabelText("Valor da venda (R$)"), { target: { value: "1.234,56" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar venda" }));
    await waitFor(() =>
      expect(vi.mocked(cliente.requisitar)).toHaveBeenCalledWith(
        expect.objectContaining({
          metodo: "POST",
          caminho: `/leads/${IDS.lead}/venda`,
          corpo: { etapaGanhoId: IDS.etapaGanho, valorCentavos: 123456 },
        }),
      ),
    );
  });

  it("venda_com_valor_zero_nao_vai_para_a_api", async () => {
    const cliente = renderizarAcoes();

    fireEvent.change(screen.getByLabelText("Valor da venda (R$)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar venda" }));

    expect(await screen.findByText("Informe um valor maior que zero.")).toBeInTheDocument();
    expect(cliente.requisitar).not.toHaveBeenCalled();
  });

  it("lead_nivel3_mostra_etapas_do_funil_vindas_do_detalhe", async () => {
    const cliente = clienteDeRotas(sessaoNivel("3_STATUS"), {
      [`GET /leads/${IDS.lead}`]: leadDetalheFix,
    });
    renderizarNaRota(cliente, `/leads/${IDS.lead}`);

    const seletor = await screen.findByRole("combobox", { name: "Nova etapa" });
    const opcoes = within(seletor).getAllByRole("option").map((o) => o.textContent);
    // Mover: a etapa atual e a de ganho não aparecem (ganho só pela venda).
    expect(opcoes).toEqual(["Escolha a etapa", "Sem interesse"]);
    expect(screen.getByLabelText("Valor da venda (R$)")).toBeEnabled();
    expect(screen.queryByText(/lista de etapas/)).not.toBeInTheDocument();
  });

  it("lead_encerrado_nao_oferece_mover_nem_vender", async () => {
    const encerrado = { ...leadDetalheFix, etapa: { id: IDS.etapaGanho, nome: "Venda fechada", categoria: "GANHO" as const } };
    const cliente = clienteDeRotas(sessaoNivel("3_STATUS"), {
      [`GET /leads/${IDS.lead}`]: encerrado,
    });
    renderizarNaRota(cliente, `/leads/${IDS.lead}`);

    expect(await screen.findByText("Este lead já foi encerrado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mover etapa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar venda" })).not.toBeInTheDocument();
  });
});
