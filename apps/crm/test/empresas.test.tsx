import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RespostaEu, ResumoEmpresaDetalhe } from "@mosaico-crm/contracts";
import type { Requisicao } from "../src/api/cliente";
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

// EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado de parceiro real.
const ID_EMPRESA = "b2222222-2222-4222-8222-222222222222";
const semAvisos = { itens: [], total: 0, naoLidos: 0, limite: 10, deslocamento: 0 };
const euGestorParceiro: RespostaEu = {
  id: "33333333-3333-4333-8333-333333333333",
  nome: "Gestor Exemplo",
  perfil: "GESTOR_PARCEIRO",
  // O servidor dá `painel.ver` ao gestor de parceiro (a tela Empresas depende dela).
  capacidades: ["leads.ver", "leads.trabalhar", "painel.ver"],
};

function empresa(extra: Partial<ResumoEmpresaDetalhe> = {}): ResumoEmpresaDetalhe {
  return {
    contaId: ID_EMPRESA,
    nome: "Empresa Exemplo A",
    tipo: "PARCEIRO",
    codigoFrente: "radio",
    ofertas: ["Oferta Exemplo"],
    abertosPorJornada: { COMPRADOR_PARCEIRO: 2 },
    nivelPortal: null,
    campanhas: [],
    chavesAtivas: 0,
    ...extra,
  };
}

const pagina = (itens: unknown[]) => ({ itens, total: itens.length, pagina: 1 });

/** Respostas da API para a ficha: a empresa e as listas de pessoas (vazias). */
function respostasDaFicha(detalhe: ResumoEmpresaDetalhe, chamadas: Requisicao[] = []) {
  return async (r: Requisicao) => {
    chamadas.push(r);
    if (r.metodo === "GET" && r.caminho === `/painel/empresas/${ID_EMPRESA}`) return detalhe;
    if (r.metodo === "POST" && r.caminho === "/atendimento/contatos/busca") return pagina([]);
    return rotasFalsas({ "GET /notificacoes/avisos": () => semAvisos })(r);
  };
}

describe("empresas (plano 004, Tarefa H)", () => {
  it("aba_afiliados_ausente_para_gestor_parceiro", async () => {
    const chamadas: Requisicao[] = [];
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), respostasDaFicha(empresa(), chamadas)),
      `/empresas/${ID_EMPRESA}`,
    );

    // Compradores da carteira aparecem; Afiliados não.
    expect(await screen.findByRole("tab", { name: "Compradores" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Afiliados" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Empresas clientes" })).toBeNull();
    // Nenhuma chamada de afiliados sai para quem não tem a aba (D10).
    const buscas = chamadas.filter((r) => r.caminho === "/atendimento/contatos/busca");
    expect(buscas.every((r) => (r.corpo as { jornada?: string }).jornada === "COMPRADOR_PARCEIRO")).toBe(true);
  });

  it("aprovados_mostra_estado_vazio_da_fase_2", async () => {
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), respostasDaFicha(empresa({ afiliadosInteressados: 3 }))),
      `/empresas/${ID_EMPRESA}`,
    );

    const abaAfiliados = await screen.findByRole("tab", { name: "Afiliados" });
    fireEvent.mouseDown(abaAfiliados, { button: 0 });
    fireEvent.click(abaAfiliados);
    expect(await screen.findByRole("heading", { name: "Aprovados para esta empresa" })).toBeTruthy();
    expect(screen.getByText(/quando a avaliação de afiliados estiver liberada/)).toBeTruthy();
    expect(screen.getByText("Nenhum afiliado aprovado para esta empresa ainda")).toBeTruthy();
  });

  it("conta_sem_codigo_frente_explica_como_ligar", async () => {
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), respostasDaFicha(empresa({ codigoFrente: null }))),
      `/empresas/${ID_EMPRESA}`,
    );

    await waitFor(() => expect(screen.getByRole("tab", { name: "Visão geral" })).toBeTruthy());
    expect(screen.getByText(/Configuração › Contas/)).toBeTruthy();
  });

  it("cartoes_nao_somam_jornadas", async () => {
    const lista = {
      itens: [
        {
          contaId: ID_EMPRESA,
          nome: "Empresa Exemplo A",
          tipo: "PARCEIRO",
          codigoFrente: "radio",
          ofertas: [],
          abertosPorJornada: { COMPRADOR_PARCEIRO: 2 },
        },
      ],
      total: 1,
    };
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), rotasFalsas({ "GET /painel/empresas": () => lista, "GET /notificacoes/avisos": () => semAvisos })),
      "/empresas",
    );
    expect(await screen.findByRole("link", { name: "Abrir a empresa Empresa Exemplo A" })).toBeTruthy();
    expect(screen.getByText("Compradores: leads abertos")).toBeTruthy();
    // Sem total geral: nenhuma linha "Total" nem soma entre jornadas.
    expect(screen.queryByText(/total/i)).toBeNull();
  });
});
