import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { Toaster } from "@mosaico-crm/ui";
import { ClienteApiProvider } from "../src/api/contexto";
import { type ClienteApi, type Requisicao } from "../src/api/cliente";
import { FichaLead } from "../src/paginas/operacao/ficha-lead";
import { clienteFalso, euAtendente, euCeo, paginaVazia } from "./ajudas";

// Plano 006, Tarefa E: "Entregar ao parceiro", selo "Com o parceiro", "Corrigir etapa" do gestor e
// "Parceiro" na linha do tempo. EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado real.

const ID_LEAD = "a1111111-1111-4111-8111-111111111111";
const ID_FUNIL = "d4444444-4444-4444-8444-444444444444";
const ID_ETAPA = "e5555555-5555-4555-8555-555555555555";
const ID_ETAPA_GANHO = "e6666666-6666-4666-8666-666666666666";
const ID_CONTA = "17777777-7777-4777-8777-777777777777";
const ID_MOVIMENTO = "f8888888-8888-4888-8888-888888888888";

/** Ficha de um lead de comprador (ou de outra jornada), com o controle e a entrega informados. */
function fichaDe(p: {
  jornada?: "COMPRADOR_PARCEIRO" | "EMPRESA";
  estado?: "ABERTO" | "GANHO";
  entregueEm?: string | null;
  controleEtapa?: "MOSAICO" | "PARCEIRO";
}) {
  const comprador = (p.jornada ?? "COMPRADOR_PARCEIRO") === "COMPRADOR_PARCEIRO";
  const estado = p.estado ?? "ABERTO";
  return {
    lead: {
      id: ID_LEAD,
      jornada: p.jornada ?? "COMPRADOR_PARCEIRO",
      contaId: ID_CONTA,
      ofertaId: ID_CONTA,
      campanhaId: null,
      nichoId: null,
      funilId: ID_FUNIL,
      etapaId: ID_ETAPA,
      categoriaBase: estado === "GANHO" ? "GANHO" : "EM_ANDAMENTO",
      estado,
      responsavelId: euAtendente.id,
      filaId: null,
      naReserva: false,
      nome: "Pessoa Exemplo Ficticio",
      morno: false,
      criadoEm: "2026-12-04T12:00:00.000Z",
      tarefa: null,
    },
    motivoPerda: null,
    contato: { telefone: "5521900000000", email: null },
    detalhes: comprador
      ? { jornada: "COMPRADOR_PARCEIRO", nome: "Pessoa Exemplo Ficticio", respostas: null }
      : { jornada: "EMPRESA", nome: "Pessoa Exemplo Ficticio", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" },
    atribuicoes: [],
    tarefaAberta: null,
    possivelMesmoContato: { visiveis: [], haOutrosRelacionados: false },
    entregueEm: p.entregueEm ?? null,
    controleEtapa: p.controleEtapa ?? "MOSAICO",
  };
}

const funil = {
  id: ID_FUNIL,
  nome: "Funil padrão",
  escopo: "PADRAO",
  contaId: null,
  campanhaId: null,
  etapas: [
    { id: ID_ETAPA, funilId: ID_FUNIL, nome: "Em conversa", categoriaBase: "EM_ANDAMENTO", ordem: 0, exemploFicticio: true },
    { id: ID_ETAPA_GANHO, funilId: ID_FUNIL, nome: "Ganho", categoriaBase: "GANHO", ordem: 1, exemploFicticio: true },
  ],
};

const linhaComParceiro = {
  leadId: ID_LEAD,
  itens: [
    {
      tipo: "ETAPA",
      id: ID_MOVIMENTO,
      em: "2026-12-05T12:00:00.000Z",
      atorContaPortalId: ID_CONTA,
      etapaId: ID_ETAPA_GANHO,
    },
  ],
};

/** Cliente com a ficha, o funil e a linha; `POST`s de entrega, correção e movimento ficam registrados. */
function clienteDaFicha(ficha: unknown, chamadas: Requisicao[], linha: unknown = { leadId: ID_LEAD, itens: [] }): ClienteApi {
  const requisitar = async (r: Requisicao) => {
    chamadas.push(r);
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}`) return ficha;
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}/funil`) return funil;
    if (r.metodo === "GET" && r.caminho === `/atendimento/leads/${ID_LEAD}/linha-do-tempo`) return linha;
    if (r.metodo === "POST" && r.caminho === `/atendimento/leads/${ID_LEAD}/entregar`) {
      return { id: ID_LEAD, entregueEm: "2030-01-10T12:00:00.000Z", entreguePorId: euAtendente.id };
    }
    if (r.metodo === "POST" && r.caminho === `/atendimento/leads/${ID_LEAD}/corrigir-etapa`) {
      return { id: ID_LEAD, jornada: "COMPRADOR_PARCEIRO", funilId: ID_FUNIL, etapaId: ID_ETAPA_GANHO, categoriaBase: "GANHO", estado: "ABERTO" };
    }
    if (r.metodo === "GET") return paginaVazia;
    throw new Error(`rota não esperada no teste: ${r.metodo} ${r.caminho}`);
  };
  return clienteFalso(async () => euAtendente, requisitar);
}

function renderFicha(cliente: ClienteApi, eu: RespostaEu) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ClienteApiProvider cliente={cliente}>
        <MemoryRouter initialEntries={[`/leads/${ID_LEAD}`]}>
          <Routes>
            <Route element={<Outlet context={eu} />}>
              <Route path="/leads/:id" element={<FichaLead />} />
            </Route>
          </Routes>
        </MemoryRouter>
        <Toaster />
      </ClienteApiProvider>
    </QueryClientProvider>,
  );
}

/** Abre a ficha e espera o cabeçalho carregar. */
async function abrir(ficha: unknown, eu: RespostaEu = euAtendente, linha?: unknown) {
  const chamadas: Requisicao[] = [];
  const r = renderFicha(clienteDaFicha(ficha, chamadas, linha), eu);
  await screen.findByRole("heading", { name: /^Lead:/ });
  return { ...r, chamadas };
}

describe("entrega ao parceiro", () => {
  it("entregar_so_aparece_em_comprador_aberto_nao_entregue", async () => {
    const aberto = await abrir(fichaDe({ jornada: "COMPRADOR_PARCEIRO" }));
    expect(screen.getByRole("form", { name: "Entregar ao parceiro" })).toBeInTheDocument();
    // o bloco diz o efeito da entrega (texto pendente da marca e da base LGPD)
    expect(screen.getByText("[PENDENTE: o que o parceiro passa a ver e efeito na próxima ação; base LGPD]")).toBeInTheDocument();
    aberto.unmount();

    const deEmpresa = await abrir(fichaDe({ jornada: "EMPRESA" }));
    expect(screen.queryByRole("form", { name: "Entregar ao parceiro" })).not.toBeInTheDocument();
    deEmpresa.unmount();

    const jaEntregue = await abrir(fichaDe({ entregueEm: "2030-01-10T12:00:00.000Z", controleEtapa: "MOSAICO" }));
    expect(screen.queryByRole("form", { name: "Entregar ao parceiro" })).not.toBeInTheDocument();
    jaEntregue.unmount();

    const encerrado = await abrir(fichaDe({ estado: "GANHO" }));
    expect(screen.queryByRole("form", { name: "Entregar ao parceiro" })).not.toBeInTheDocument();
    encerrado.unmount();
  });

  it("entregar_exige_data_de_acompanhamento", async () => {
    const { chamadas } = await abrir(fichaDe({ jornada: "COMPRADOR_PARCEIRO" }));
    const form = screen.getByRole("form", { name: "Entregar ao parceiro" });

    fireEvent.click(within(form).getByRole("button", { name: "Entregar ao parceiro" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Informe a data do acompanhamento.");

    fireEvent.change(within(form).getByLabelText("Acompanhar até (horário de Brasília)"), { target: { value: "2020-01-10T09:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Entregar ao parceiro" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("O acompanhamento precisa vencer no futuro.");
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);

    fireEvent.change(within(form).getByLabelText("Acompanhar até (horário de Brasília)"), { target: { value: "2030-01-10T09:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Entregar ao parceiro" }));
    await waitFor(() => {
      const envio = chamadas.find((c) => c.metodo === "POST" && c.caminho === `/atendimento/leads/${ID_LEAD}/entregar`);
      expect(envio?.corpo).toEqual({ acompanharEm: "2030-01-10T09:00:00-03:00" });
    });
  });

  it("lead_com_parceiro_mostra_selo_e_esconde_mover_para_atendente", async () => {
    const { chamadas } = await abrir(
      fichaDe({ jornada: "COMPRADOR_PARCEIRO", entregueEm: "2030-01-10T12:00:00.000Z", controleEtapa: "PARCEIRO" }),
      euAtendente,
    );
    expect(screen.getByText("Com o parceiro")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Mover etapa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Corrigir etapa" })).not.toBeInTheDocument();
    expect(screen.getByText("Só o parceiro move a etapa deste lead.")).toBeInTheDocument();
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);
  });

  it("gestor_ve_corrigir_etapa_com_motivo_obrigatorio", async () => {
    const { chamadas } = await abrir(
      fichaDe({ jornada: "COMPRADOR_PARCEIRO", entregueEm: "2030-01-10T12:00:00.000Z", controleEtapa: "PARCEIRO" }),
      euCeo,
    );
    expect(screen.queryByRole("form", { name: "Mover etapa" })).not.toBeInTheDocument();
    // as etapas vêm do funil (outra consulta): espera o formulário aparecer
    const form = await screen.findByRole("form", { name: "Corrigir etapa" });

    fireEvent.change(within(form).getByLabelText("Nova etapa"), { target: { value: ID_ETAPA_GANHO } });
    fireEvent.click(within(form).getByRole("button", { name: "Corrigir etapa" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Informe o motivo da correção.");
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);

    fireEvent.change(within(form).getByLabelText("Motivo da correção"), { target: { value: "Correção combinada com o parceiro" } });
    fireEvent.click(within(form).getByRole("button", { name: "Corrigir etapa" }));
    await waitFor(() => {
      const envio = chamadas.find((c) => c.metodo === "POST" && c.caminho === `/atendimento/leads/${ID_LEAD}/corrigir-etapa`);
      expect(envio?.corpo).toEqual({ etapaId: ID_ETAPA_GANHO, motivoCorrecao: "Correção combinada com o parceiro" });
    });
  });

  it("linha_do_tempo_mostra_parceiro", async () => {
    await abrir(fichaDe({ jornada: "COMPRADOR_PARCEIRO", entregueEm: "2030-01-10T12:00:00.000Z", controleEtapa: "PARCEIRO" }), euCeo, linhaComParceiro);
    const item = await screen.findByText(/Etapa alterada/);
    expect(item.closest("li")).toHaveTextContent("Parceiro");
  });
});
