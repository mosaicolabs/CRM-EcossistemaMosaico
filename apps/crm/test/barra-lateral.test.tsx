import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { menuPara, MENU, trilhaDe } from "../src/app/navegacao";
import { clienteFalso, euAtendente, euCeo, renderizarApp, rotasFalsas } from "./ajudas";
import { definirLarguraDaJanela } from "./configuracao";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));
vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeEach(() => {
  clerk.estado.signOut = vi.fn();
});

const semAvisos = { itens: [], total: 0, naoLidos: 0 };
const cliente = (eu = euCeo) => clienteFalso(vi.fn().mockResolvedValue(eu), rotasFalsas({ "GET /notificacoes/avisos": () => semAvisos }));

describe("menu (dados)", () => {
  it("menu_mostra_so_itens_das_capacidades", () => {
    const atendente = menuPara(euAtendente.capacidades);
    expect(atendente.map((g) => g.titulo)).toEqual(["Visão geral", "Operação"]);
    expect(atendente.flatMap((g) => g.itens.map((i) => i.rotulo))).toEqual(["Início", "Fila de leads", "Minhas tarefas"]);
    const ceo = menuPara(euCeo.capacidades);
    expect(ceo.map((g) => g.titulo)).toEqual(["Visão geral", "Operação", "Configuração"]);
    // Relacionamento existe na estrutura, mas sem item (Contatos e Empresas chegam nas Tarefas G e H).
    expect(MENU.map((g) => g.titulo)).toContain("Relacionamento");
    expect(ceo.map((g) => g.titulo)).not.toContain("Relacionamento");
  });

  it("trilha_do_breadcrumb", () => {
    expect(trilhaDe("/leads")).toEqual([{ rotulo: "Operação" }, { rotulo: "Fila de leads" }]);
    expect(trilhaDe("/leads/abc")).toEqual([{ rotulo: "Operação" }, { rotulo: "Fila de leads", caminho: "/leads" }, { rotulo: "Ficha do lead" }]);
    expect(trilhaDe("/nada")).toEqual([]);
  });
});

describe("barra lateral", () => {
  it("item_ativo_tem_aria_current", async () => {
    renderizarApp(cliente(), "/leads");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    await waitFor(() => expect(within(menu).getByRole("link", { name: "Fila de leads" })).toHaveAttribute("aria-current", "page"));
    expect(within(menu).getByRole("link", { name: "Fila de leads" })).toHaveAttribute("data-active", "true");
    expect(within(menu).getByRole("link", { name: "Início" })).not.toHaveAttribute("aria-current");
    // breadcrumb acompanha a rota
    const topo = screen.getByRole("banner");
    expect(within(topo).getByRole("navigation", { name: "Trilha de navegação" })).toHaveTextContent("Fila de leads");
  });

  it("sidebar_recolhida_mantem_rotulos_acessiveis", async () => {
    renderizarApp(cliente(), "/inicio");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    fireEvent.click(screen.getByRole("button", { name: "Alternar menu lateral" }));
    const lateral = menu.closest("[data-slot=sidebar]") as HTMLElement;
    await waitFor(() => expect(lateral).toHaveAttribute("data-state", "collapsed"));
    // O estado lembrado é só true/false.
    expect(window.localStorage.getItem("crm.sidebar.recolhida")).toBe("true");
    // Recolhida, cada ícone continua com nome acessível e dica.
    const link = within(menu).getByRole("link", { name: "Fila de leads" });
    expect(link).toHaveAttribute("aria-label", "Fila de leads");
    fireEvent.focus(link);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Fila de leads");
    // Ícones decorativos escondidos dos leitores de tela.
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("estado_recolhido_e_lembrado_ao_reabrir", async () => {
    window.localStorage.setItem("crm.sidebar.recolhida", "true");
    renderizarApp(cliente(), "/inicio");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    expect((menu.closest("[data-slot=sidebar]") as HTMLElement)).toHaveAttribute("data-state", "collapsed");
  });

  it("no_celular_menu_abre_em_sheet", async () => {
    definirLarguraDaJanela(390);
    renderizarApp(cliente(), "/inicio");
    await screen.findByRole("banner");
    // Fechado: o menu não está na página.
    expect(screen.queryByRole("navigation", { name: "Menu principal" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Alternar menu lateral" }));
    const folha = await screen.findByRole("dialog");
    expect(within(folha).getByRole("navigation", { name: "Menu principal" })).toBeInTheDocument();
    expect(within(folha).getByRole("link", { name: "Fila de leads" })).toBeInTheDocument();
    // Escolher um item fecha a folha.
    act(() => {
      fireEvent.click(within(folha).getByRole("link", { name: "Fila de leads" }));
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("pular_para_conteudo_e_o_primeiro_foco", async () => {
    renderizarApp(cliente(), "/inicio");
    await screen.findByRole("banner");
    const foco = Array.from(document.body.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])"));
    expect(foco[0]).toHaveTextContent("Pular para o conteúdo");
    expect(foco[0]).toHaveAttribute("href", "#conteudo");
    fireEvent.click(foco[0]!);
    expect(document.getElementById("conteudo")).toHaveFocus();
    expect(document.getElementById("conteudo")?.tagName).toBe("MAIN");
  });

  it("menu_do_perfil_mostra_nome_perfil_e_sai", async () => {
    renderizarApp(cliente(euAtendente), "/inicio");
    const gatilho = await screen.findByRole("button", { name: "Menu do perfil de Paulo Lima" });
    fireEvent.keyDown(gatilho, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Paulo Lima")).toBeInTheDocument();
    expect(within(menu).getByText("Atendente")).toBeInTheDocument();
    // atendente trabalha leads: a disponibilidade aparece (consulta ainda sem dado válido no teste: não quebra)
    expect(within(menu).getByText(/Disponibilidade:/)).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Sair" }));
    expect(clerk.estado.signOut).toHaveBeenCalledTimes(1);
  });
});
