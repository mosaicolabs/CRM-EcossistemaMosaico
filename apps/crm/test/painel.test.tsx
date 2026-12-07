import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { KPIS_PAINEL, KPIS_PAINEL_AFILIADOS } from "@mosaico-crm/contracts";
import type { Requisicao } from "../src/api/cliente";
import { clienteFalso, euAtendente, euCeo, renderizarApp, rotasFalsas } from "./ajudas";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeAll(() => {
  // jsdom não tem ResizeObserver (o gráfico responsivo usa).
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  clerk.estado.isSignedIn = true;
});

// EXEMPLO FICTÍCIO: ids, nomes e números de teste, sem dado real.
const ID_CONTA_A = "17777777-7777-4777-8777-777777777777";
const ID_CONTA_B = "18888888-8888-4888-8888-888888888888";
const ID_ATENDENTE = "22222222-2222-4222-8222-222222222222";

const numeros = (entradas: number, ganhos: number) => ({
  entradas,
  novos: entradas - ganhos,
  emAndamento: 0,
  ganhos,
  perdidos: 0,
  conversao: entradas === 0 ? null : ganhos / entradas,
});

const funil = (escopo = "TUDO") => ({
  escopo,
  periodo: { inicio: "2026-11-05", fim: "2026-12-04" },
  anterior: { inicio: "2026-10-06", fim: "2026-11-04" },
  agrupamento: "jornada",
  linhas: [
    { jornada: "AFILIADO", chave: null, atual: numeros(3, 1), anterior: numeros(2, 0) },
    { jornada: "EMPRESA", chave: null, atual: numeros(0, 0), anterior: numeros(0, 0) },
    { jornada: "COMPRADOR_PARCEIRO", chave: null, atual: numeros(4, 2), anterior: numeros(1, 1) },
  ],
});

const equipe = (escopo = "TUDO") => ({
  escopo,
  periodo: { inicio: "2026-11-05", fim: "2026-12-04" },
  referencia: "2026-12-04T13:00:00.000Z",
  porJornada: ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"].map((jornada, i) => ({
    jornada,
    tempoPrimeiroContato: { medianaMinutosUteis: i === 1 ? 120 : null, medidos: i === 1 ? 1 : 0, aguardando: 1, semHorario: 0 },
    leadsParados: i,
    tarefasAtrasadas: i,
  })),
  porAtendente: [
    {
      jornada: "EMPRESA",
      responsavelId: ID_ATENDENTE,
      responsavelNome: "Atendente Exemplo Ficticio",
      entradas: 1,
      ganhos: 0,
      perdidos: 0,
      medianaMinutosUteis: 120,
      medidos: 3,
      leadsParados: 1,
      tarefasAtrasadas: 1,
    },
  ],
});

const rotulos = (escopo: string, contas: { id: string; nome: string }[]) => ({
  escopo,
  jornada: null,
  jornadas: escopo === "CONTAS" ? ["COMPRADOR_PARCEIRO"] : ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"],
  contas,
  campanhas: [],
  nichos: [],
  etapas: [],
});
/** O painel é um pedaço carregado sob demanda (com o Recharts): sob carga, a 1ª espera é maior. */
const LENTO = { timeout: 5000 };
const semAvisos = { itens: [], total: 0, naoLidos: 0, limite: 20, deslocamento: 0 };

function montar(eu = euCeo, extra: Record<string, (r: Requisicao) => unknown> = {}) {
  const chamadas: Requisicao[] = [];
  const requisitar = rotasFalsas({
    "GET /painel/funil": () => funil(),
    "GET /painel/equipe": () => equipe(),
    "GET /atendimento/rotulos-da-fila": () => rotulos("TUDO", [{ id: ID_CONTA_A, nome: "Conta Alfa Ficticia" }]),
    "GET /notificacoes/avisos": () => semAvisos,
    ...extra,
  });
  renderizarApp(
    clienteFalso(vi.fn().mockResolvedValue(eu), async (r) => {
      chamadas.push(r);
      return requisitar(r);
    }),
    "/painel",
  );
  return chamadas;
}

describe("crm.painel (T1.9)", () => {
  it("kpi_tem_definicao", async () => {
    montar();
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    await screen.findByRole("table", { name: /Equipe e prazos por jornada/ }, LENTO);

    for (const [chave, kpi] of Object.entries(KPIS_PAINEL)) {
      const gatilhos = screen.getAllByRole("button", { name: new RegExp(`^${kpi.nome}`) });
      expect(gatilhos.length, chave).toBeGreaterThan(0);
      const gatilho = gatilhos[0]!;
      // A definição é a descrição acessível do gatilho, mesmo fechada.
      const id = gatilho.getAttribute("aria-describedby");
      expect(id, chave).toBeTruthy();
      const dica = document.getElementById(id!)!;
      expect(dica).toHaveAttribute("role", "tooltip");
      expect(dica).not.toBeVisible();

      // Foco do teclado abre; Esc fecha.
      fireEvent.focus(gatilho);
      expect(dica).toBeVisible();
      expect(dica).toHaveTextContent(kpi.definicao);
      expect(dica).toHaveTextContent(kpi.fonte);
      fireEvent.keyDown(gatilho, { key: "Escape" });
      expect(dica).not.toBeVisible();
      fireEvent.blur(gatilho);

      // Passar o mouse também abre.
      fireEvent.mouseEnter(gatilho);
      expect(dica).toBeVisible();
      fireEvent.mouseLeave(gatilho);
      expect(dica).not.toBeVisible();
    }
  });

  it("dica_alcancavel_pelo_ponteiro_e_fecha_com_esc_de_qualquer_lugar", async () => {
    montar();
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    const gatilho = screen.getAllByRole("button", { name: /^Conversão/ })[0]!;
    const dica = document.getElementById(gatilho.getAttribute("aria-describedby")!)!;
    expect(dica).toHaveClass("pt-1");

    // WCAG 1.4.13: o ponteiro sai do botão para a dica e ela continua aberta.
    fireEvent.mouseOver(gatilho);
    expect(dica).toBeVisible();
    fireEvent.mouseOut(gatilho, { relatedTarget: dica });
    fireEvent.mouseOver(dica, { relatedTarget: gatilho });
    expect(dica).toBeVisible();
    // Esc fecha mesmo com o foco fora do botão.
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(dica).not.toBeVisible();
    fireEvent.mouseOut(dica, { relatedTarget: document.body });
    expect(dica).not.toBeVisible();
  });

  it("toque_alterna_a_dica", async () => {
    montar();
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    const gatilho = screen.getAllByRole("button", { name: /^Entradas/ })[0]!;
    const dica = document.getElementById(gatilho.getAttribute("aria-describedby")!)!;
    // Sequência real de um toque: pointerdown, mouseover/mouseenter e focus de compatibilidade,
    // e só então o click. O 1º toque deixa a dica aberta.
    fireEvent.pointerDown(gatilho, { pointerType: "touch" });
    fireEvent.mouseOver(gatilho);
    fireEvent.focus(gatilho);
    fireEvent.click(gatilho);
    expect(dica).toBeVisible();
    // O 2º toque (mesma sequência, já dentro e com foco) fecha.
    fireEvent.pointerDown(gatilho, { pointerType: "touch" });
    fireEvent.mouseOver(gatilho);
    fireEvent.click(gatilho);
    expect(dica).not.toBeVisible();
    // Tocar fora: o mouseout de compatibilidade e o blur não reabrem.
    fireEvent.mouseOut(gatilho, { relatedTarget: document.body });
    fireEvent.blur(gatilho, { relatedTarget: null });
    expect(dica).not.toBeVisible();
    // Mouse: o clique nunca fecha a dica que o hover abriu.
    fireEvent.mouseOver(gatilho);
    fireEvent.pointerDown(gatilho, { pointerType: "mouse" });
    fireEvent.focus(gatilho);
    fireEvent.click(gatilho);
    expect(dica).toBeVisible();
  });

  it("blur_para_a_propria_dica_nao_fecha", async () => {
    montar();
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    const gatilho = screen.getAllByRole("button", { name: /^Ganhos/ })[0]!;
    const dica = document.getElementById(gatilho.getAttribute("aria-describedby")!)!;
    // Clique com o mouse e depois no texto da dica: o botão perde o foco, o ponteiro está dentro.
    fireEvent.mouseOver(gatilho);
    fireEvent.focus(gatilho);
    fireEvent.mouseOut(gatilho, { relatedTarget: dica });
    fireEvent.mouseOver(dica, { relatedTarget: gatilho });
    fireEvent.blur(gatilho, { relatedTarget: null });
    expect(dica).toBeVisible();
    // Foco indo para dentro do invólucro também mantém; para fora (sem ponteiro dentro), fecha.
    fireEvent.mouseOut(dica, { relatedTarget: document.body });
    fireEvent.focus(gatilho);
    fireEvent.blur(gatilho, { relatedTarget: dica });
    expect(dica).toBeVisible();
    fireEvent.focus(gatilho);
    fireEvent.blur(gatilho, { relatedTarget: document.body });
    expect(dica).not.toBeVisible();
  });

  it("enter_depois_do_foco_nao_fecha_a_dica", async () => {
    montar();
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    const gatilho = screen.getAllByRole("button", { name: /^Perdidos/ })[0]!;
    const dica = document.getElementById(gatilho.getAttribute("aria-describedby")!)!;
    // Tab abre; o 1º Enter/Espaço (click sem pointerdown) mantém; os seguintes alternam.
    fireEvent.focus(gatilho);
    expect(dica).toBeVisible();
    fireEvent.click(gatilho);
    expect(dica).toBeVisible();
    fireEvent.click(gatilho);
    expect(dica).not.toBeVisible();
    fireEvent.click(gatilho);
    expect(dica).toBeVisible();
  });

  it("jornadas_nunca_somadas_num_mesmo_total_sem_rotulo", async () => {
    montar();
    const tabela = await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas.map((l) => within(l).getAllByRole("rowheader")[0]!.textContent)).toEqual([
      "Afiliado (Renda Mosaico)",
      "Empresa (serviços)",
      "Comprador de parceiro",
    ]);
    // Nenhuma linha ou célula de total que some as jornadas (3 + 0 + 4).
    expect(screen.queryByText(/^total/i)).not.toBeInTheDocument();
    expect(within(tabela).queryByRole("cell", { name: "7" })).not.toBeInTheDocument();
    // O gráfico tem alternativa em texto, por jornada.
    const grafico = screen.getByRole("img", { name: /^Entradas, ganhos e perdidos por jornada no período\./ });
    expect(grafico).toHaveAccessibleName(expect.stringContaining("Afiliado (Renda Mosaico): 3 entradas, 1 ganhos"));
    expect(screen.getByText(/Metas: \[PENDENTE\]/)).toBeInTheDocument();
  });

  it("mostra_tempo_util_e_desempenho_por_atendente", async () => {
    montar();
    const porJornada = await screen.findByRole("table", { name: /Equipe e prazos por jornada/ }, LENTO);
    const empresa = within(porJornada).getByRole("rowheader", { name: "Empresa (serviços)" }).closest("tr")!;
    expect(within(empresa).getByRole("cell", { name: "2 h 00 min úteis (1 lead medido)" })).toBeInTheDocument();
    const porAtendente = screen.getByRole("table", { name: /Desempenho por atendente/ });
    const atendente = within(porAtendente).getByRole("rowheader", { name: "Atendente Exemplo Ficticio" }).closest("tr")!;
    expect(within(atendente).getByRole("cell", { name: "2 h 00 min úteis (3 leads medidos)" })).toBeInTheDocument();
    // Cabeçalhos de coluna com escopo explícito.
    expect(within(porAtendente).getAllByRole("columnheader").every((th) => th.getAttribute("scope") === "col")).toBe(true);
  });

  it("filtros_do_periodo_vao_para_a_api_rotulados", async () => {
    const chamadas = montar();
    const inicio = await screen.findByLabelText("Início do período", {}, LENTO);
    fireEvent.change(inicio, { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Fim do período"), { target: { value: "2026-11-30" } });
    await waitFor(() =>
      expect(chamadas.some((c) => c.caminho === "/painel/funil" && c.consulta?.["inicio"] === "2026-11-01" && c.consulta?.["fim"] === "2026-11-30")).toBe(true),
    );
    fireEvent.change(screen.getByLabelText("Agrupar o funil por"), { target: { value: "conta" } });
    await waitFor(() => expect(chamadas.some((c) => c.caminho === "/painel/funil" && c.consulta?.["agrupamento"] === "conta")).toBe(true));
  });

  it("painel_gestor_parceiro_com_varias_contas_usa_o_seletor_da_carteira", async () => {
    const euGestor = { id: "33333333-3333-4333-8333-333333333333", nome: "Gestor Exemplo Ficticio", perfil: "GESTOR_PARCEIRO" as const, capacidades: ["leads.ver", "leads.trabalhar", "painel.ver"] };
    const chamadas = montar(euGestor, {
      "GET /atendimento/rotulos-da-fila": () =>
        rotulos("CONTAS", [
          { id: ID_CONTA_A, nome: "Conta Alfa Ficticia" },
          { id: ID_CONTA_B, nome: "Conta Beta Ficticia" },
        ]),
      "GET /painel/funil": () => funil("CONTAS"),
      "GET /painel/equipe": () => equipe("CONTAS"),
    });
    const conta = await screen.findByRole("combobox", { name: "Conta" }, LENTO);
    // Sem "Todas": a conta é obrigatória e só as da carteira aparecem.
    expect(within(conta).getAllByRole("option").map((o) => o.textContent)).toEqual(["Conta Alfa Ficticia", "Conta Beta Ficticia"]);
    await waitFor(() => expect(chamadas.some((c) => c.caminho === "/painel/funil" && c.consulta?.["contaId"] === ID_CONTA_A)).toBe(true));
    // Nenhuma chamada do painel saiu sem conta (o servidor recusaria).
    expect(chamadas.filter((c) => c.caminho.startsWith("/painel/")).every((c) => c.consulta?.["contaId"] !== undefined)).toBe(true);
    fireEvent.change(conta, { target: { value: ID_CONTA_B } });
    await waitFor(() => expect(chamadas.some((c) => c.caminho === "/painel/equipe" && c.consulta?.["contaId"] === ID_CONTA_B)).toBe(true));
  });

  it("atendente_nao_ve_o_painel", async () => {
    montar(euAtendente);
    expect(await screen.findByText("Sem permissão para esta área", {}, LENTO)).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Menu principal" })).queryByRole("link", { name: "Painel" })).not.toBeInTheDocument();
  });
});

// Seção Afiliados (plano 005, Tarefa G): só CEO e gestor de afiliados; dados EXEMPLO FICTÍCIO.
const afiliados = {
  periodo: { inicio: "2026-11-01", fim: "2026-11-30" },
  cadastros: 3,
  emAvaliacao: 1,
  semAvaliacao: 0,
  aprovados: 1,
  recusados: 1,
  liberados: 0,
  tempoMedioAvaliacaoHoras: 18,
  mornos: 2,
  frios: 1,
  definicoes: KPIS_PAINEL_AFILIADOS,
};

describe("crm.painel.afiliados (plano 005, Tarefa G)", () => {
  it("secao_afiliados_so_para_quem_avalia", async () => {
    const chamadas = montar(euCeo, { "GET /painel/afiliados": () => afiliados });
    expect(await screen.findByRole("heading", { name: "Afiliados (Renda Mosaico)" }, LENTO)).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: /Afiliados por situação de hoje/ }, LENTO)).toBeInTheDocument();
    await waitFor(() => expect(chamadas.some((c) => c.caminho === "/painel/afiliados")).toBe(true));
  });

  it("secao_afiliados_escondida_do_gestor_de_parceiro", async () => {
    const euGestor = { id: "33333333-3333-4333-8333-333333333333", nome: "Gestor Exemplo Ficticio", perfil: "GESTOR_PARCEIRO" as const, capacidades: ["leads.ver", "leads.trabalhar", "painel.ver"] };
    const chamadas = montar(euGestor, {
      "GET /painel/funil": () => funil("CONTAS"),
      "GET /painel/equipe": () => equipe("CONTAS"),
      "GET /atendimento/rotulos-da-fila": () => rotulos("CONTAS", [{ id: ID_CONTA_A, nome: "Conta Alfa Ficticia" }]),
    });
    await screen.findByRole("table", { name: /Funil por jornada/ }, LENTO);
    expect(screen.queryByRole("heading", { name: "Afiliados (Renda Mosaico)" })).not.toBeInTheDocument();
    expect(chamadas.some((c) => c.caminho === "/painel/afiliados")).toBe(false);
  });

  it("kpi_afiliados_tem_definicao", async () => {
    montar(euCeo, { "GET /painel/afiliados": () => afiliados });
    await screen.findByRole("table", { name: /Afiliados por situação de hoje/ }, LENTO);
    for (const [chave, kpi] of Object.entries(KPIS_PAINEL_AFILIADOS)) {
      const gatilho = within(screen.getByRole("table", { name: /Afiliados por situação de hoje/ })).getByRole("button", { name: new RegExp(`^${kpi.nome}`) });
      fireEvent.focus(gatilho);
      const dica = document.getElementById(gatilho.getAttribute("aria-describedby")!)!;
      expect(dica, chave).toHaveTextContent(kpi.definicao);
      expect(dica, chave).toHaveTextContent(kpi.fonte);
      fireEvent.keyDown(gatilho, { key: "Escape" });
    }
  });
});
