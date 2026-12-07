import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router";
import { Toaster } from "@mosaico-crm/ui";
import { ClienteApiProvider } from "../src/api/contexto";
import { type ClienteApi, type Requisicao } from "../src/api/cliente";
import { FichaLead } from "../src/paginas/operacao/ficha-lead";
import { clienteFalso, euAtendente } from "./ajudas";

// EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado real.
const ID_LEAD = "a1111111-1111-4111-8111-111111111111";
const ID_FUNIL = "d4444444-4444-4444-8444-444444444444";
const ID_ETAPA = "e5555555-5555-4555-8555-555555555555";
const ID_TAREFA = "c3333333-3333-4333-8333-333333333333";
const ID_CONTA = "17777777-7777-4777-8777-777777777777";

const lead = {
  id: ID_LEAD,
  jornada: "EMPRESA",
  contaId: ID_CONTA,
  ofertaId: ID_CONTA,
  campanhaId: null,
  nichoId: null,
  funilId: ID_FUNIL,
  etapaId: ID_ETAPA,
  categoriaBase: "EM_ANDAMENTO",
  estado: "ABERTO",
  responsavelId: euAtendente.id,
  filaId: null,
  naReserva: false,
  nome: "Pessoa Exemplo Ficticio",
  morno: false,
  criadoEm: "2026-12-04T12:00:00.000Z",
  tarefa: { id: ID_TAREFA, tipo: "PROXIMA_ACAO", descricao: "Primeiro contato", vencimento: "2026-12-04T12:30:00.000Z", prazoEstourado: false },
};

const ficha = {
  lead,
  motivoPerda: null,
  contato: { telefone: "5521900000000", email: null },
  detalhes: { jornada: "EMPRESA", nome: "Pessoa Exemplo Ficticio", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" },
  atribuicoes: [],
  tarefaAberta: {
    id: ID_TAREFA,
    leadId: ID_LEAD,
    tipo: "PROXIMA_ACAO",
    descricao: "Primeiro contato",
    vencimento: "2026-12-04T12:30:00.000Z",
    estado: "ABERTA",
    prazoEstouradoEm: null,
    encerradaEm: null,
    criadoEm: "2026-12-04T12:00:00.000Z",
  },
  possivelMesmoContato: { visiveis: [], haOutrosRelacionados: false },
  entregueEm: null,
  controleEtapa: "MOSAICO",
};

const funil = {
  id: ID_FUNIL,
  nome: "Funil padrão",
  etapas: [
    { id: ID_ETAPA, funilId: ID_FUNIL, nome: "Em conversa", categoriaBase: "EM_ANDAMENTO", ordem: 0, exemploFicticio: true },
    { id: "e6666666-6666-4666-8666-666666666666", funilId: ID_FUNIL, nome: "Ganho", categoriaBase: "GANHO", ordem: 1, exemploFicticio: true },
  ],
};

function clienteDaFicha(chamadas: Requisicao[]): ClienteApi {
  const requisitar = async (r: Requisicao) => {
    chamadas.push(r);
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}`) return ficha;
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}/funil`) return funil;
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}/linha-do-tempo`) return { itens: [] };
    if (r.metodo === "GET") return { itens: [], total: 0, limite: 50, deslocamento: 0 };
    throw new Error(`rota não esperada no teste: ${r.metodo} ${r.caminho}`);
  };
  return clienteFalso(async () => euAtendente, requisitar);
}

function renderFicha(cliente: ClienteApi) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>
        <MemoryRouter initialEntries={[`/leads/${ID_LEAD}`]}>
          <Routes>
            <Route element={<Outlet context={euAtendente} />}>
              <Route path="/leads/:id" element={<FichaLead />} />
            </Route>
          </Routes>
        </MemoryRouter>
        <Toaster />
      </ClienteApiProvider>
    </QueryClientProvider>,
  );
}

describe("ficha do lead", () => {
  it("ficha_mantem_regra_de_concluir_com_proxima_acao", async () => {
    const chamadas: Requisicao[] = [];
    renderFicha(clienteDaFicha(chamadas));

    expect(await screen.findByRole("heading", { name: "Lead: Pessoa Exemplo Ficticio" })).toBeInTheDocument();
    const form = screen.getByRole("form", { name: "Concluir tarefa" });
    fireEvent.click(within(form).getByRole("button", { name: "Concluir tarefa" }));

    expect(await within(form).findByRole("alert")).toHaveTextContent("Informe a próxima ação: descrição e vencimento.");
    expect(chamadas.some((c) => c.metodo === "POST" && c.caminho.includes("/concluir"))).toBe(false);
  });
});
