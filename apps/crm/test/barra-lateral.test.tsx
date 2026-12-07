import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
  it("menu_mostra_so_itens_das_capacidades", async () => {
    const { unmount } = renderizarApp(cliente(euAtendente), "/inicio");
    const menuAtendente = await screen.findByRole("navigation", { name: "Menu principal" });
    expect(within(menuAtendente).getAllByRole("link").map((l) => l.textContent)).toEqual(["Início", "Fila de leads", "Minhas tarefas", "Contatos"]);
    expect(within(menuAtendente).queryByText("Configuração")).not.toBeInTheDocument();
    expect(within(menuAtendente).getByText("Relacionamento")).toBeInTheDocument();
    unmount();
    renderizarApp(cliente(euCeo), "/inicio");
    const menuCeo = await screen.findByRole("navigation", { name: "Menu principal" });
    for (const grupo of ["Visão geral", "Operação", "Relacionamento", "Configuração"]) expect(within(menuCeo).getByText(grupo)).toBeInTheDocument();
    expect(within(menuCeo).getByRole("link", { name: "Contatos" })).toBeInTheDocument();
    expect(within(menuCeo).getByRole("link", { name: "Painel" })).toBeInTheDocument();
  });

  it("menuPara_oculta_grupo_vazio_e_item_sem_capacidade", () => {
    const atendente = menuPara(euAtendente.capacidades);
    expect(atendente.map((g) => g.titulo)).toEqual(["Visão geral", "Operação", "Relacionamento"]);
    expect(atendente.flatMap((g) => g.itens.map((i) => i.rotulo))).toEqual(["Início", "Fila de leads", "Minhas tarefas", "Contatos"]);
    const ceo = menuPara(euCeo.capacidades);
    expect(ceo.map((g) => g.titulo)).toEqual(["Visão geral", "Operação", "Relacionamento", "Configuração"]);
    // Empresas (Tarefa H) exige painel.ver: CEO e gestores veem; o atendente não.
    expect(MENU.map((g) => g.titulo)).toContain("Relacionamento");
    expect(ceo.find((g) => g.titulo === "Relacionamento")?.itens.map((i) => i.caminho)).toEqual(["/contatos", "/empresas"]);
    expect(atendente.find((g) => g.titulo === "Relacionamento")?.itens.map((i) => i.caminho)).toEqual(["/contatos"]);
    // Sem a capacidade leads.ver, o grupo Relacionamento some junto com Contatos.
    expect(menuPara([]).map((g) => g.titulo)).not.toContain("Relacionamento");
  });

  it("trilha_do_breadcrumb", () => {
    expect(trilhaDe("/leads")).toEqual([{ rotulo: "Operação" }, { rotulo: "Fila de leads" }]);
    expect(trilhaDe("/contatos")).toEqual([{ rotulo: "Relacionamento" }, { rotulo: "Contatos" }]);
    expect(trilhaDe("/leads/abc")).toEqual([{ rotulo: "Operação" }, { rotulo: "Fila de leads", caminho: "/leads" }, { rotulo: "Ficha do lead" }]);
    expect(trilhaDe("/nada")).toEqual([]);
    expect(trilhaDe("/configuracao/atendentes/abc")).toEqual([
      { rotulo: "Configuração" },
      { rotulo: "Filas", caminho: "/configuracao/filas" },
      { rotulo: "Horário do atendente" },
    ]);
  });

  it("toda_rota_de_rotas_tsx_tem_trilha", () => {
    const fonte = readFileSync(resolve(process.cwd(), "src/app/rotas.tsx"), "utf8");
    const caminhos: string[] = [];
    let pai = "";
    for (const linha of fonte.split("\n")) {
      const grupo = /<Route path="([^"*]+)">\s*$/.exec(linha);
      if (grupo) pai = `/${grupo[1]}`;
      if (linha.includes("</Route>") && !linha.includes("<Route ")) pai = "";
      const rota = /<Route path="([^"*]+)" element=/.exec(linha);
      if (rota) caminhos.push(`${pai}/${rota[1]}`.replace(/:[A-Za-z]+/g, "abc"));
    }
    expect(caminhos.length).toBeGreaterThan(15);
    expect(caminhos).toContain("/configuracao/atendentes/abc");
    for (const c of caminhos) expect(trilhaDe(c), c).not.toEqual([]);
  });
});

describe("barra lateral", () => {
  it("item_ativo_tem_aria_current", async () => {
    renderizarApp(cliente(), "/leads");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    await waitFor(() => expect(within(menu).getByRole("link", { name: "Fila de leads" })).toHaveAttribute("aria-current", "page"));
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

  it("valor_invalido_no_localstorage_volta_para_expandido", async () => {
    window.localStorage.setItem("crm.sidebar.recolhida", "talvez");
    renderizarApp(cliente(), "/inicio");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    expect(menu.closest("[data-slot=sidebar]")).toHaveAttribute("data-state", "expanded");
  });

  it("atalho_ctrl_b_alterna_fora_de_campo_e_nao_dentro_de_input", async () => {
    renderizarApp(cliente(), "/inicio");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    const lateral = menu.closest("[data-slot=sidebar]") as HTMLElement;
    expect(lateral).toHaveAttribute("data-state", "expanded");
    fireEvent.keyDown(document.body, { key: "b", ctrlKey: true });
    await waitFor(() => expect(lateral).toHaveAttribute("data-state", "collapsed"));
    fireEvent.keyDown(document.body, { key: "b", metaKey: true });
    await waitFor(() => expect(lateral).toHaveAttribute("data-state", "expanded"));
    const campo = document.createElement("input");
    const area = document.createElement("textarea");
    document.body.append(campo, area);
    fireEvent.keyDown(campo, { key: "b", ctrlKey: true });
    fireEvent.keyDown(area, { key: "b", metaKey: true });
    expect(lateral).toHaveAttribute("data-state", "expanded");
    campo.remove();
    area.remove();
  });

  it("gatilho_do_menu_expoe_aria_expanded", async () => {
    renderizarApp(cliente(), "/inicio");
    const gatilho = await screen.findByRole("button", { name: "Alternar menu lateral" });
    expect(gatilho).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(gatilho);
    await waitFor(() => expect(gatilho).toHaveAttribute("aria-expanded", "false"));
  });

  it("disponibilidade_so_e_consultada_ao_abrir_o_menu_de_quem_trabalha_leads", async () => {
    const eu = vi.fn();
    const consultas = (requisitar: ReturnType<typeof vi.fn>) => requisitar.mock.calls.filter(([r]) => r.caminho === "/atendimento/eu");
    const atendimento = { usuarioId: "u", disponivel: true, horarioTrabalho: null };

    // Gestor sem `leads.trabalhar`: nem fechado nem aberto consulta.
    const gestor = { ...euCeo, nome: "Gestora Exemplo", perfil: "GESTOR_AFILIADOS" as const, capacidades: ["leads.ver", "painel.ver"] };
    const reqCeo = vi.fn(rotasFalsas({ "GET /notificacoes/avisos": () => semAvisos, "GET /atendimento/eu": () => atendimento }));
    const { unmount } = renderizarApp(clienteFalso(eu.mockResolvedValue(gestor), reqCeo), "/inicio");
    const gatilhoCeo = await screen.findByRole("button", { name: "Menu do perfil de Gestora Exemplo" });
    fireEvent.keyDown(gatilhoCeo, { key: "Enter" });
    await screen.findByRole("menu");
    expect(screen.queryByText(/Disponibilidade:/)).not.toBeInTheDocument();
    expect(consultas(reqCeo)).toHaveLength(0);
    unmount();

    // Atendente: nada antes de abrir; uma consulta ao abrir.
    const reqAt = vi.fn(rotasFalsas({ "GET /notificacoes/avisos": () => semAvisos, "GET /atendimento/eu": () => atendimento }));
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), reqAt), "/inicio");
    const gatilho = await screen.findByRole("button", { name: "Menu do perfil de Paulo Lima" });
    expect(consultas(reqAt)).toHaveLength(0);
    fireEvent.keyDown(gatilho, { key: "Enter" });
    expect(await screen.findByText("Disponibilidade: Disponível")).toBeInTheDocument();
    expect(consultas(reqAt)).toHaveLength(1);
  });
});
