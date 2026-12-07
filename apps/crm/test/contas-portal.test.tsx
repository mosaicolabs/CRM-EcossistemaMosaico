import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { ErroApi, type Requisicao } from "../src/api/cliente";
import { clienteFalso, euCeo, pagina, renderizarApp, rotasFalsas } from "./ajudas";

// Plano 006, Tarefa E: bloco "Portal" por conta de parceiro, em Configuração › Contas. Só o CEO
// (`portal.gerenciar`) vê e age; EXEMPLO FICTÍCIO: nomes e e-mails de teste (@example.com).

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

const ID_INTERNA = "88888888-8888-4888-8888-888888888888";
const ID_PARCEIRA = "99999999-9999-4999-8999-999999999999";
const ID_SEM_NIVEL = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const interna = { id: ID_INTERNA, tipo: "INTERNA", nome: "Mosaico", nivelPortal: null, codigoFrente: null };
const parceira = { id: ID_PARCEIRA, tipo: "PARCEIRO", nome: "Canella & Santos", nivelPortal: "1_AGREGADO", codigoFrente: null };
const semNivel = { id: ID_SEM_NIVEL, tipo: "PARCEIRO", nome: "AVENOS", nivelPortal: null, codigoFrente: null };

const ceoComPortal: RespostaEu = { ...euCeo, capacidades: [...euCeo.capacidades, "portal.gerenciar"] };
const semPortal: RespostaEu = { ...euCeo, perfil: "GESTOR_PARCEIRO" };

beforeEach(() => {
  clerk.estado.isSignedIn = true;
});

/** Abre o menu de ações da linha (⋯) pelo teclado e escolhe uma ação. */
async function escolherNaLinha(tabela: HTMLElement, item: string, acao: string) {
  const gatilho = within(tabela).getByRole("button", { name: `Ações de ${item}` });
  act(() => gatilho.focus());
  fireEvent.keyDown(gatilho, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: acao }));
}

/** Rotas das contas: a lista de contas do catálogo, a lista de contas de portal e as ações de convite. */
function rotas(lista: { contaId: string; estado: string; emailMascarado: string }[], extras: Record<string, (r: Requisicao) => unknown> = {}) {
  const base = rotasFalsas({
    "GET /catalogo/contas": () => pagina([interna, parceira, semNivel]),
    "GET /contas-portal": () => lista,
    ...extras,
  });
  return vi.fn(async (r: Requisicao) => base(r));
}

async function abrirEdicao(item: string) {
  const tabela = await screen.findByRole("table", { name: "Contas" });
  await escolherNaLinha(tabela, item, "Editar");
  return screen.findByRole("dialog");
}

describe("contas de portal", () => {
  it("bloco_portal_so_para_ceo_e_conta_parceiro", async () => {
    // CEO, conta de parceiro com nível e sem acesso: o bloco aparece com o convite.
    const cliente = rotas([]);
    const { unmount } = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente), "/configuracao/contas");
    await abrirEdicao("Canella & Santos");
    const bloco = await screen.findByRole("region", { name: "Portal" });
    expect(within(bloco).getByRole("button", { name: "Convidar" })).toBeInTheDocument();
    unmount();

    // CEO, conta INTERNA: nenhum bloco de portal.
    const cliente2 = rotas([]);
    const { unmount: sair2 } = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente2), "/configuracao/contas");
    await abrirEdicao("Mosaico");
    expect(screen.queryByRole("region", { name: "Portal" })).not.toBeInTheDocument();
    sair2();

    // CEO, parceiro sem nível: avisa que precisa escolher o nível antes de convidar.
    const cliente3 = rotas([]);
    const { unmount: sair3 } = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente3), "/configuracao/contas");
    await abrirEdicao("AVENOS");
    const bloco3 = await screen.findByRole("region", { name: "Portal" });
    expect(within(bloco3).getByText("Escolha o nível do portal antes de convidar.")).toBeInTheDocument();
    expect(within(bloco3).queryByRole("button", { name: "Convidar" })).not.toBeInTheDocument();
    sair3();

    // Sem `portal.gerenciar` (gestor de parceiro): o bloco não aparece e a lista de contas de portal nem é pedida.
    const cliente4 = rotas([]);
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(semPortal), cliente4), "/configuracao/contas");
    await abrirEdicao("Canella & Santos");
    expect(screen.queryByRole("region", { name: "Portal" })).not.toBeInTheDocument();
    expect(cliente4.mock.calls.some(([r]) => r.caminho === "/contas-portal")).toBe(false);
  });

  it("convidar_valida_email_e_mostra_mascarado", async () => {
    // A lista de contas de portal passa a mostrar o convite depois do POST (a tela recarrega).
    let lista: { contaId: string; estado: string; emailMascarado: string }[] = [];
    const convidar = vi.fn((r: Requisicao) => {
      const corpo = r.corpo as { contaId: string };
      lista = [{ contaId: corpo.contaId, estado: "CONVIDADA", emailMascarado: "c***@e***.com" }];
      return lista[0];
    });
    const cliente = vi.fn(async (r: Requisicao) => rotasFalsas({
      "GET /catalogo/contas": () => pagina([interna, parceira, semNivel]),
      "GET /contas-portal": () => lista,
      "POST /contas-portal": convidar,
    })(r));
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente), "/configuracao/contas");
    await abrirEdicao("Canella & Santos");
    const bloco = await screen.findByRole("region", { name: "Portal" });

    fireEvent.change(within(bloco).getByLabelText("E-mail da conta de parceiro"), { target: { value: "nao-e-email" } });
    fireEvent.click(within(bloco).getByRole("button", { name: "Convidar" }));
    expect(await within(bloco).findByRole("alert")).toHaveTextContent("Informe um e-mail válido.");
    expect(convidar).not.toHaveBeenCalled();

    fireEvent.change(within(bloco).getByLabelText("E-mail da conta de parceiro"), { target: { value: "contato@example.com" } });
    fireEvent.click(within(bloco).getByRole("button", { name: "Convidar" }));
    await waitFor(() => expect(convidar).toHaveBeenCalledTimes(1));
    expect(convidar.mock.calls[0]?.[0].corpo).toEqual({ contaId: ID_PARCEIRA, email: "contato@example.com" });
    // Mostra só o e-mail mascarado, nunca o endereço completo.
    expect(await within(bloco).findByText("c***@e***.com")).toBeInTheDocument();
    expect(screen.queryByText("contato@example.com")).not.toBeInTheDocument();
  });

  it("bloquear_pede_confirmacao", async () => {
    const lista = [{ contaId: ID_PARCEIRA, estado: "ATIVA", emailMascarado: "c***@e***.com" }];
    const bloquear = vi.fn(() => ({ ...lista[0], estado: "BLOQUEADA" }));
    const cliente = rotas(lista, { [`POST /contas-portal/${ID_PARCEIRA}/bloquear`]: bloquear });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente), "/configuracao/contas");
    await abrirEdicao("Canella & Santos");
    const bloco = await screen.findByRole("region", { name: "Portal" });

    fireEvent.click(within(bloco).getByRole("button", { name: "Bloquear acesso" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(bloquear).not.toHaveBeenCalled();

    fireEvent.click(within(dialogo).getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(bloquear).toHaveBeenCalledTimes(1));
  });

  it("erro_ao_bloquear_aparece_na_tela", async () => {
    const lista = [{ contaId: ID_PARCEIRA, estado: "ATIVA", emailMascarado: "c***@e***.com" }];
    const bloquear = vi.fn(() => {
      throw new ErroApi({ status: 503, codigo: "INDISPONIVEL", mensagem: "x", requestId: "req-bloqueio-1" });
    });
    const cliente = rotas(lista, { [`POST /contas-portal/${ID_PARCEIRA}/bloquear`]: bloquear });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(ceoComPortal), cliente), "/configuracao/contas");
    await abrirEdicao("Canella & Santos");
    const bloco = await screen.findByRole("region", { name: "Portal" });

    fireEvent.click(within(bloco).getByRole("button", { name: "Bloquear acesso" }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(bloquear).toHaveBeenCalledTimes(1));
    // a falha da API aparece no próprio bloco, não só no console
    expect(await within(bloco).findByText("O serviço está indisponível")).toBeInTheDocument();
  });
});
