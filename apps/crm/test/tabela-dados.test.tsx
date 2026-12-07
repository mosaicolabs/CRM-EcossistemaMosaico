import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@mosaico-crm/ui";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../src/componentes/tabela-dados";

/** EXEMPLO FICTÍCIO: linhas de teste, sem dado real. */
interface Item {
  id: string;
  nome: string;
  tipo: "INTERNA" | "PARCEIRO";
  ofertas: number;
}

const ID_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOME_LONGO = "Conta Fictícia com um nome muito comprido que não cabe na coluna da tabela de jeito nenhum";

const itens: Item[] = [
  { id: ID_A, nome: "Conta Alfa", tipo: "INTERNA", ofertas: 3 },
  { id: ID_B, nome: NOME_LONGO, tipo: "PARCEIRO", ofertas: 12 },
];

const colunas: ColunaDados<Item>[] = [
  { id: "nome", cabecalho: "Nome", texto: (i) => i.nome, truncar: true },
  { id: "tipo", cabecalho: "Tipo", texto: (i) => (i.tipo === "INTERNA" ? "Interna" : "Parceiro") },
  { id: "ofertas", cabecalho: "Ofertas", texto: (i) => String(i.ofertas), numerico: true },
];

const filtroTipo: DefFiltro = {
  chave: "tipo",
  rotulo: "Tipo",
  tipo: "opcao",
  opcoes: [
    { valor: "INTERNA", rotulo: "Interna" },
    { valor: "PARCEIRO", rotulo: "Parceiro" },
  ],
};

/** Mostra a URL atual para o teste conferir o que foi para a query. */
function Url() {
  const local = useLocation();
  return <div data-testid="url">{local.search}</div>;
}

function Tela({ dados = itens, aoEditar = vi.fn(), aoExcluir = vi.fn() }: { dados?: Item[]; aoEditar?: (i: Item) => void; aoExcluir?: (i: Item) => void }) {
  const { filtros, pagina, definirPagina } = useTabelaNaUrl([filtroTipo]);
  const visiveis = dados.filter((i) => (filtros.valores.tipo ? i.tipo === filtros.valores.tipo : true));
  return (
    <>
      <TabelaDados<Item>
        rotulo="Contas"
        colunas={colunas}
        dados={visiveis}
        idDe={(i) => i.id}
        total={visiveis.length}
        pagina={pagina}
        limite={50}
        aoMudarPagina={definirPagina}
        filtros={filtros}
        acaoPrincipal={<Button>Nova conta</Button>}
        rotuloLinha={(i) => i.nome}
        acoesLinha={(i) => [
          { rotulo: "Editar", aoSelecionar: () => aoEditar(i) },
          { rotulo: "Excluir", aoSelecionar: () => aoExcluir(i), destrutiva: true },
        ]}
        vazio={{ titulo: "Nenhuma conta cadastrada.", descricao: "Crie a primeira conta." }}
      />
      <Url />
    </>
  );
}

function montar(rota = "/configuracao/contas", props: Parameters<typeof Tela>[0] = {}) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Tela {...props} />
    </MemoryRouter>,
  );
}

/** Abre um menu do Radix pelo teclado (o jsdom não simula o pointerdown do clique). */
function abrirMenu(gatilho: HTMLElement) {
  act(() => {
    gatilho.focus();
  });
  fireEvent.keyDown(gatilho, { key: "Enter" });
}

describe("TabelaDados", () => {
  it("filtros_ficam_na_url_e_voltam_ao_recarregar", async () => {
    const { unmount } = montar();
    abrirMenu(screen.getByRole("button", { name: /Tipo/ }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Parceiro" }));

    expect(screen.getByTestId("url").textContent).toBe("?tipo=PARCEIRO");
    const tabela = screen.getByRole("table", { name: "Contas" });
    expect(within(tabela).queryByText("Conta Alfa")).not.toBeInTheDocument();
    const url = screen.getByTestId("url").textContent ?? "";
    unmount();

    // "Recarregar": monta de novo na mesma URL; o filtro volta marcado.
    montar(`/configuracao/contas${url}`);
    expect(screen.getByRole("button", { name: /Tipo/ })).toHaveTextContent("Parceiro");
    expect(within(screen.getByRole("table", { name: "Contas" })).queryByText("Conta Alfa")).not.toBeInTheDocument();
  });

  it("valor_estranho_na_url_e_ignorado", () => {
    montar("/configuracao/contas?tipo=ana%40exemplo.test&pagina=abc");
    expect(screen.getByRole("button", { name: /Tipo/ })).not.toHaveTextContent("ana");
    expect(within(screen.getByRole("table", { name: "Contas" })).getByText("Conta Alfa")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpar filtros" })).not.toBeInTheDocument();
  });

  it("limpar_filtros_volta_ao_estado_inicial", async () => {
    montar("/configuracao/contas?tipo=INTERNA&pagina=2");
    expect(within(screen.getByRole("table", { name: "Contas" })).queryByText(NOME_LONGO)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByTestId("url").textContent).toBe("");
    expect(within(screen.getByRole("table", { name: "Contas" })).getByText(NOME_LONGO)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpar filtros" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tipo/ })).not.toHaveTextContent("Interna");
  });

  it("acoes_da_linha_em_menu_com_rotulo_acessivel", async () => {
    const aoEditar = vi.fn();
    const aoExcluir = vi.fn();
    montar(undefined, { aoEditar, aoExcluir });
    const tabela = screen.getByRole("table", { name: "Contas" });
    // Na linha só há o gatilho do menu, com nome que diz de qual item são as ações.
    expect(within(tabela).queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    const gatilho = within(tabela).getByRole("button", { name: "Ações de Conta Alfa" });
    expect(gatilho).toHaveAttribute("aria-haspopup", "menu");

    abrirMenu(gatilho);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Editar", "Excluir"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Excluir" }));
    expect(aoExcluir).toHaveBeenCalledWith(itens[0]);
    expect(aoEditar).not.toHaveBeenCalled();
  });

  it("estado_vazio_com_acao_principal", () => {
    montar(undefined, { dados: [] });
    const vazio = screen.getByRole("status");
    expect(vazio).toHaveTextContent("Nenhuma conta cadastrada.");
    expect(within(vazio).getByRole("button", { name: "Nova conta" })).toBeInTheDocument();
    // A ação principal aparece uma vez só (no estado vazio, não repetida no topo).
    expect(screen.getAllByRole("button", { name: "Nova conta" })).toHaveLength(1);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("vazio_por_filtro_oferece_limpar_filtros", () => {
    montar("/configuracao/contas?tipo=INTERNA", { dados: [itens[1]!] });
    const vazio = screen.getByRole("status");
    expect(vazio).toHaveTextContent("Nenhum resultado com esses filtros.");
    fireEvent.click(within(vazio).getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByRole("table", { name: "Contas" })).toBeInTheDocument();
  });

  it("texto_longo_trunca_com_titulo_completo", () => {
    montar();
    const celula = within(screen.getByRole("table", { name: "Contas" })).getByText(NOME_LONGO);
    expect(celula).toHaveClass("truncate");
    expect(celula).toHaveAttribute("title", NOME_LONGO);
  });

  it("celula_customizada_truncada_mantem_titulo_completo", () => {
    const comLink: ColunaDados<Item>[] = [
      { id: "nome", cabecalho: "Nome", texto: (i) => i.nome, celula: (i) => <a href="#conta">{i.nome}</a>, truncar: true },
    ];
    render(
      <TabelaDados<Item> rotulo="Contas" colunas={comLink} dados={[itens[1]!]} idDe={(i) => i.id} total={1} pagina={1} limite={50} aoMudarPagina={vi.fn()} vazio={{ titulo: "Nada." }} />,
    );
    const link = within(screen.getByRole("table", { name: "Contas" })).getByRole("link", { name: NOME_LONGO });
    expect(link.parentElement).toHaveClass("truncate");
    expect(link.parentElement).toHaveAttribute("title", NOME_LONGO);
  });

  it("pagina_absurda_na_url_volta_para_1", () => {
    function Pagina() {
      const { pagina } = useTabelaNaUrl([]);
      return <span data-testid="pagina">{pagina}</span>;
    }
    render(
      <MemoryRouter initialEntries={["/x?pagina=99999999"]}>
        <Pagina />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("pagina")).toHaveTextContent("1");
  });

  it("numeros_em_tabular_nums_e_paginacao_na_url", () => {
    const muitos: Item[] = Array.from({ length: 3 }, (_, n) => ({ id: `${n}`.padStart(8, "c") + "-cccc-4ccc-8ccc-cccccccccccc", nome: `Conta ${n}`, tipo: "INTERNA", ofertas: n }));
    function Paginada() {
      const { pagina, definirPagina } = useTabelaNaUrl([]);
      return (
        <>
          <TabelaDados<Item>
            rotulo="Contas"
            colunas={colunas}
            dados={muitos}
            idDe={(i) => i.id}
            total={120}
            pagina={pagina}
            limite={50}
            aoMudarPagina={definirPagina}
            vazio={{ titulo: "Nada." }}
          />
          <Url />
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={["/x"]}>
        <Paginada />
      </MemoryRouter>,
    );
    expect(within(screen.getByRole("table", { name: "Contas" })).getByText("2")).toHaveClass("tabular-nums");
    const nav = screen.getByRole("navigation", { name: "Paginação" });
    expect(within(nav).getByText(/1–50 de 120/)).toHaveClass("tabular-nums");
    expect(within(nav).getByRole("button", { name: /Anterior/ })).toBeDisabled();
    fireEvent.click(within(nav).getByRole("button", { name: /Próxima/ }));
    expect(screen.getByTestId("url")).toHaveTextContent("?pagina=2");
    expect(within(nav).getByText(/51–100 de 120/)).toBeInTheDocument();
  });
});
