import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes, useLocation } from "react-router";
import { Toaster } from "@mosaico-crm/ui";
import { ClienteApiProvider } from "../src/api/contexto";
import { type ClienteApi, type Requisicao } from "../src/api/cliente";
import { FilaLeads } from "../src/paginas/operacao/fila-leads";
import { decidirMovimento } from "../src/paginas/operacao/quadro-funil";
import { clienteFalso, euAtendente } from "./ajudas";

// EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado real.
const ID_FUNIL = "d4444444-4444-4444-8444-444444444444";
const ID_CONTA = "17777777-7777-4777-8777-777777777777";
const ETAPA_NOVO = "e1000000-0000-4000-8000-000000000001";
const ETAPA_PROPOSTA = "e1000000-0000-4000-8000-000000000002";
const ETAPA_GANHO = "e1000000-0000-4000-8000-000000000003";
const ETAPA_PERDIDO = "e1000000-0000-4000-8000-000000000004";
const ID_LEAD_NOVO = "a1111111-1111-4111-8111-111111111111";
const ID_LEAD_SEM_NOME = "a2222222-2222-4222-8222-222222222222";
const ID_LEAD_PROPOSTA = "a3333333-3333-4333-8333-333333333333";

/** Etapas na ordem em que `/rotulos-da-fila` as devolve (a ordem do funil). */
const ETAPAS = [
  { id: ETAPA_NOVO, nome: "Novo contato", categoriaBase: "NOVO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
  { id: ETAPA_PROPOSTA, nome: "Proposta enviada", categoriaBase: "EM_ANDAMENTO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
  { id: ETAPA_GANHO, nome: "Venda fechada", categoriaBase: "GANHO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
  { id: ETAPA_PERDIDO, nome: "Sem interesse", categoriaBase: "PERDIDO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
];

const rotulos = {
  escopo: "FILAS",
  jornada: null,
  jornadas: ["EMPRESA"],
  contas: [{ id: ID_CONTA, nome: "Conta Alfa Ficticia" }],
  campanhas: [],
  nichos: [],
  etapas: ETAPAS,
};

function lead(id: string, nome: string | null, etapaId: string) {
  return {
    id,
    jornada: "EMPRESA",
    contaId: ID_CONTA,
    ofertaId: ID_CONTA,
    campanhaId: null,
    nichoId: null,
    funilId: ID_FUNIL,
    etapaId,
    categoriaBase: "NOVO",
    estado: "ABERTO",
    responsavelId: euAtendente.id,
    filaId: null,
    naReserva: false,
    nome,
    morno: false,
    criadoEm: "2026-12-04T12:00:00.000Z",
    tarefa: null,
  };
}

const LEADS_POR_ETAPA: Record<string, unknown[]> = {
  [ETAPA_NOVO]: [lead(ID_LEAD_NOVO, "Lead Novo Ficticio", ETAPA_NOVO), lead(ID_LEAD_SEM_NOME, null, ETAPA_NOVO)],
  [ETAPA_PROPOSTA]: [lead(ID_LEAD_PROPOSTA, "Lead Proposta Ficticio", ETAPA_PROPOSTA)],
  [ETAPA_GANHO]: [],
  [ETAPA_PERDIDO]: [],
};

/** Sem `etapaId` (a lista), devolve todos os leads; com ele (uma coluna do quadro), só os dessa etapa. */
function listaDeLeads(etapaId: unknown) {
  const itens = etapaId === undefined ? Object.values(LEADS_POR_ETAPA).flat() : (LEADS_POR_ETAPA[String(etapaId)] ?? []);
  return { itens, total: itens.length, limite: 50, deslocamento: 0 };
}

/** Cliente falso: rótulos, leads por etapa e movimento; as chamadas ficam em `chamadas`. */
function clienteDoQuadro(chamadas: Requisicao[]): ClienteApi {
  const requisitar = async (r: Requisicao) => {
    chamadas.push(r);
    if (r.metodo === "GET" && r.caminho === "/atendimento/rotulos-da-fila") return rotulos;
    if (r.metodo === "GET" && r.caminho === "/atendimento/leads") return listaDeLeads(r.consulta?.etapaId);
    if (r.metodo === "POST" && r.caminho.endsWith("/etapa")) return { id: ID_LEAD_NOVO, jornada: "EMPRESA", funilId: ID_FUNIL, etapaId: ETAPA_PERDIDO, categoriaBase: "PERDIDO", estado: "PERDIDO" };
    if (r.metodo === "GET") return { itens: [], total: 0, limite: 50, deslocamento: 0 };
    throw new Error(`rota não esperada no teste: ${r.metodo} ${r.caminho}`);
  };
  return clienteFalso(async () => euAtendente, requisitar);
}

/** Mostra a URL atual, para checar o que ficou na barra de endereço (`modo`, `funil`). */
function URLAtual() {
  const local = useLocation();
  return <output data-testid="url">{`${local.pathname}${local.search}`}</output>;
}

function renderQuadro(cliente: ClienteApi, rota: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>
        <MemoryRouter initialEntries={[rota]}>
          <Routes>
            <Route element={<Outlet context={euAtendente} />}>
              <Route
                path="/leads"
                element={
                  <>
                    <FilaLeads />
                    <URLAtual />
                  </>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
        <Toaster />
      </ClienteApiProvider>
    </QueryClientProvider>,
  );
}

const ROTA_QUADRO = `/leads?modo=quadro&funil=${ID_FUNIL}`;

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("arrastar no quadro (decidirMovimento)", () => {
  const etapa = (id: string, categoriaBase: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO") => ({ id, nome: id, categoriaBase, funilId: ID_FUNIL, funilNome: "Funil" });

  it("soltar_na_mesma_coluna_nao_faz_nada", () => {
    expect(decidirMovimento({ etapaId: ETAPA_NOVO, estado: "ABERTO" }, etapa(ETAPA_NOVO, "NOVO"))).toBe("nada");
  });

  it("etapa_comum_e_ganho_movem_direto", () => {
    expect(decidirMovimento({ etapaId: ETAPA_NOVO, estado: "ABERTO" }, etapa(ETAPA_PROPOSTA, "EM_ANDAMENTO"))).toBe("direto");
    expect(decidirMovimento({ etapaId: ETAPA_NOVO, estado: "ABERTO" }, etapa(ETAPA_GANHO, "GANHO"))).toBe("direto");
  });

  it("perdido_e_reabrir_pedem_a_folha", () => {
    expect(decidirMovimento({ etapaId: ETAPA_NOVO, estado: "ABERTO" }, etapa(ETAPA_PERDIDO, "PERDIDO"))).toBe("folha");
    expect(decidirMovimento({ etapaId: ETAPA_GANHO, estado: "GANHO" }, etapa(ETAPA_PROPOSTA, "EM_ANDAMENTO"))).toBe("folha");
  });
});

describe("quadro do funil", () => {
  it("quadro_agrupa_por_etapa_na_ordem_do_funil", async () => {
    const chamadas: Requisicao[] = [];
    renderQuadro(clienteDoQuadro(chamadas), ROTA_QUADRO);

    await screen.findByText("Lead Novo Ficticio");
    const colunas = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(colunas).toEqual(["Novo contato", "Proposta enviada", "Venda fechada", "Sem interesse"]);

    const novo = screen.getByRole("heading", { name: "Novo contato" }).closest("section")!;
    expect(within(novo).getByText("Lead Novo Ficticio")).toBeInTheDocument();
    expect(within(novo).queryByText("Lead Proposta Ficticio")).not.toBeInTheDocument();
  });

  it("mover_para_perdido_pede_motivo", async () => {
    const chamadas: Requisicao[] = [];
    renderQuadro(clienteDoQuadro(chamadas), ROTA_QUADRO);

    const gatilho = await screen.findByRole("button", { name: "Mover para… (Lead Novo Ficticio)" });
    fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false, pointerType: "mouse" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sem interesse" }));

    const folha = await screen.findByRole("dialog");
    fireEvent.click(within(folha).getByRole("button", { name: "Mover lead" }));
    expect(await within(folha).findByRole("alert")).toHaveTextContent("Informe o motivo da perda.");
    expect(chamadas.some((c) => c.metodo === "POST" && c.caminho.endsWith("/etapa"))).toBe(false);

    fireEvent.change(within(folha).getByLabelText("Motivo da perda"), { target: { value: "Sem orçamento agora" } });
    fireEvent.click(within(folha).getByRole("button", { name: "Mover lead" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.caminho === `/atendimento/leads/${ID_LEAD_NOVO}/etapa`)).toBe(true));
    const envio = chamadas.find((c) => c.metodo === "POST" && c.caminho.endsWith("/etapa"));
    expect(envio?.corpo).toMatchObject({ etapaId: ETAPA_PERDIDO, motivo: "Sem orçamento agora" });
  });

  it("cartao_sem_nome_mostra_iniciais_de_fallback", async () => {
    renderQuadro(clienteDoQuadro([]), ROTA_QUADRO);

    const gatilho = await screen.findByRole("button", { name: "Mover para… (Sem nome)" });
    const cartao = gatilho.closest("li")!;
    expect(within(cartao).getByText("Sem nome")).toBeInTheDocument();
    expect(within(cartao).getByText("?")).toBeInTheDocument();
  });

  it("etapa_tem_rotulo_e_icone_alem_da_cor", async () => {
    renderQuadro(clienteDoQuadro([]), ROTA_QUADRO);

    const coluna = (await screen.findByRole("heading", { name: "Sem interesse" })).closest("section")!;
    const rotulo = within(coluna).getByText("Perdido");
    expect(rotulo.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("alternancia_lista_quadro_fica_na_url", async () => {
    renderQuadro(clienteDoQuadro([]), "/leads?funil=" + ID_FUNIL);

    await screen.findByRole("table", { name: "Fila de leads" });
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("modo=quadro"));
    expect(await screen.findByRole("heading", { name: "Novo contato" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Lista" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("modo=lista"));
    expect(await screen.findByRole("table", { name: "Fila de leads" })).toBeInTheDocument();
  });
});
