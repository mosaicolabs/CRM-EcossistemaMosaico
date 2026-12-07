/**
 * Configuração › Critérios e Regra da nota (plano 005, Tarefa E). Critério desativado não some do
 * histórico nem é apagado; a regra da nota publica uma versão nova (nunca edita a anterior). EXEMPLO
 * FICTÍCIO: nomes e pontos de teste.
 */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Requisicao } from "../src/api/cliente";
import { clienteFalso, euCeo, renderizarApp, rotasFalsas } from "./ajudas";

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

const ID_ATIVO = "e1111111-1111-4111-8111-111111111111";
const ID_DESATIVADO = "e2222222-2222-4222-8222-222222222222";
const AGORA = "2026-12-04T12:00:00.000Z";

const criterioAtivo = { id: ID_ATIVO, nome: "Critério ativo EXEMPLO FICTÍCIO", descricao: null, ativo: true, ordem: 0 };
const criterioDesativado = { id: ID_DESATIVADO, nome: "Critério antigo EXEMPLO FICTÍCIO", descricao: "Texto de teste", ativo: false, ordem: 1 };

function servidor(chamadas: Requisicao[], rotas: Record<string, (r: Requisicao) => unknown> = {}) {
  const base = rotasFalsas({
    "GET /afiliados/criterios": () => ({ itens: [criterioAtivo, criterioDesativado] }),
    "GET /afiliados/regras-nota/ativa": () => null,
    "GET /afiliados/regras-nota": () => ({ itens: [] }),
    ...rotas,
  });
  return async (r: Requisicao) => {
    chamadas.push(r);
    return base(r);
  };
}

function abrir(chamadas: Requisicao[], rota: string, rotas?: Record<string, (r: Requisicao) => unknown>) {
  return renderizarApp(clienteFalso(async () => euCeo, servidor(chamadas, rotas)), rota);
}

/** Abre o menu de ações da linha (⋯) pelo teclado e escolhe uma ação. */
async function escolherNaLinha(linha: HTMLElement, item: string, acao: string) {
  const gatilho = within(linha).getByRole("button", { name: `Ações de ${item}` });
  act(() => gatilho.focus());
  fireEvent.keyDown(gatilho, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: acao }));
}

describe("Configuração de afiliados (Tarefa E)", () => {
  it("criterios_lista_desativados_com_rotulo_e_nao_apaga", async () => {
    const chamadas: Requisicao[] = [];
    abrir(chamadas, "/configuracao/criterios");

    expect(await screen.findByRole("heading", { name: "Critérios de avaliação" })).toBeInTheDocument();
    const linhaAntiga = (await screen.findByText("Critério antigo EXEMPLO FICTÍCIO")).closest("tr")!;
    expect(within(linhaAntiga).getByText("Desativado")).toBeInTheDocument();

    // Desativar pede confirmação, usa o endpoint de desativação e nunca apaga.
    const linhaAtiva = screen.getByText("Critério ativo EXEMPLO FICTÍCIO").closest("tr")!;
    await escolherNaLinha(linhaAtiva, "Critério ativo EXEMPLO FICTÍCIO", "Desativar");
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Desativar critério" }));

    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === `/afiliados/criterios/${ID_ATIVO}/desativar`)).toBe(true));
    expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
  });

  it("criterio_novo_entra_ativo_e_envia_so_o_nome", async () => {
    const chamadas: Requisicao[] = [];
    abrir(chamadas, "/configuracao/criterios", {
      "POST /afiliados/criterios": () => ({ id: "e3333333-3333-4333-8333-333333333333", nome: "Critério novo EXEMPLO FICTÍCIO", descricao: null, ativo: true, ordem: 2 }),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Novo critério" }));
    const painel = await screen.findByRole("dialog", { name: "Novo critério" });
    fireEvent.change(within(painel).getByLabelText("Nome"), { target: { value: "Critério novo EXEMPLO FICTÍCIO" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Criar" }));

    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === "/afiliados/criterios")).toBe(true));
    const corpo = chamadas.find((c) => c.metodo === "POST" && c.caminho === "/afiliados/criterios")!.corpo;
    expect(corpo).toEqual({ nome: "Critério novo EXEMPLO FICTÍCIO" });
  });

  it("regra_sem_versao_ativa_mostra_pendente", async () => {
    abrir([], "/configuracao/regra-nota");
    expect(await screen.findByRole("heading", { name: "Regra da nota" })).toBeInTheDocument();
    expect(await screen.findByText(/Nenhuma regra ativa/)).toBeInTheDocument();
    expect(screen.getByText(/\[PENDENTE\]/)).toBeInTheDocument();
  });

  it("regra_nota_publica_nova_versao_com_pontos_e_bonus", async () => {
    const chamadas: Requisicao[] = [];
    abrir(chamadas, "/configuracao/regra-nota", {
      "POST /afiliados/regras-nota": () => ({
        id: "e4444444-4444-4444-8444-444444444444",
        versao: 1,
        ativa: true,
        pesos: { vendas: { atual: 30 }, segmentos: {}, pagamento: {}, comoConheceu: {} },
        bonusMorno: 5,
        criadaEm: AGORA,
        criadaPor: euCeo.id,
      }),
    });
    fireEvent.change(await screen.findByLabelText("Pontos para Sim, trabalha com vendas hoje"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Bônus para quem clicou em Quero indicar"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar nova versão" }));

    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === "/afiliados/regras-nota")).toBe(true));
    const corpo = chamadas.find((c) => c.metodo === "POST" && c.caminho === "/afiliados/regras-nota")!.corpo as {
      pesos: { vendas: Record<string, number> };
      bonusMorno: number;
    };
    expect(corpo.pesos.vendas).toEqual({ atual: 30 });
    expect(corpo.bonusMorno).toBe(5);
  });
});
