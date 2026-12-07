import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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

/** Rótulos da fila como o servidor os devolve: o escopo e as jornadas que o perfil vê. */
const ROTULOS_TUDO = {
  escopo: "TUDO",
  jornada: null,
  jornadas: ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"],
  contas: [],
  campanhas: [],
  nichos: [],
  etapas: [],
};
const ROTULOS_GESTOR_PARCEIRO = { ...ROTULOS_TUDO, escopo: "CONTAS", jornadas: ["COMPRADOR_PARCEIRO"] };

/**
 * Respostas da API para a ficha: a empresa, as listas de pessoas e os aprovados (Tarefa F). O POST
 * com `contaDirecionadaId` devolve `aprovados`; as outras buscas voltam vazias.
 */
function respostasDaFicha(
  detalhe: ResumoEmpresaDetalhe,
  chamadas: Requisicao[] = [],
  rotulos: unknown = ROTULOS_TUDO,
  aprovados: unknown[] = [],
  totalAprovados?: number,
) {
  return async (r: Requisicao) => {
    chamadas.push(r);
    if (r.metodo === "GET" && r.caminho === `/painel/empresas/${ID_EMPRESA}`) return detalhe;
    if (r.metodo === "GET" && r.caminho === "/atendimento/rotulos-da-fila") return rotulos;
    if (r.metodo === "POST" && r.caminho === "/atendimento/contatos/busca") {
      const corpo = r.corpo as { contaDirecionadaId?: string };
      if (!corpo.contaDirecionadaId) return pagina([]);
      // `totalAprovados` simula mais itens que a 1ª página (o total vem do servidor, não da lista).
      return { ...pagina(aprovados), total: totalAprovados ?? aprovados.length };
    }
    return rotasFalsas({ "GET /notificacoes/avisos": () => semAvisos })(r);
  };
}

describe("empresas (plano 004, Tarefa H)", () => {
  it("aba_afiliados_ausente_para_gestor_parceiro", async () => {
    const chamadas: Requisicao[] = [];
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), respostasDaFicha(empresa(), chamadas, ROTULOS_GESTOR_PARCEIRO)),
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

  it("aprovados_vazio_explica_quando_aparecem", async () => {
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), respostasDaFicha(empresa({ afiliadosInteressados: 3 }))),
      `/empresas/${ID_EMPRESA}`,
    );

    const abaAfiliados = await screen.findByRole("tab", { name: "Afiliados" });
    fireEvent.mouseDown(abaAfiliados, { button: 0 });
    fireEvent.click(abaAfiliados);
    expect(await screen.findByRole("heading", { name: "Aprovados para esta empresa" })).toBeTruthy();
    expect(await screen.findByText("Nenhum afiliado aprovado para esta empresa ainda")).toBeTruthy();
    // O texto diz quando aparecem; não cita mais a Fase 2 nem a liberação genérica.
    expect(screen.getByText(/Aparecem aqui quando a avaliação aprova um afiliado/)).toBeTruthy();
    expect(screen.queryByText(/Fase 2/)).toBeNull();
    expect(screen.queryByText(/estiver liberada/)).toBeNull();
  });

  it("aprovados_lista_aguardando_e_liberados", async () => {
    const chamadas: Requisicao[] = [];
    const ID_APROVADO_A = "c1111111-1111-4111-8111-111111111111";
    const ID_LIBERADO_B = "c2222222-2222-4222-8222-222222222222";
    // EXEMPLO FICTÍCIO: a resposta da busca de contatos traz só o que a lista mostra (sem telefone nem e-mail).
    const item = (leadId: string, nome: string, situacaoAvaliacao: string) => ({
      leadId,
      nome,
      rotuloSecundario: "Cidade Exemplo/RJ",
      conta: "Conta Exemplo",
      oferta: "Oferta Exemplo",
      etapa: { nome: "Novo contato", categoriaBase: "NOVO" },
      responsavel: null,
      ultimaAtividadeEm: "2026-12-05T12:00:00.000Z",
      origem: null,
      situacaoAvaliacao,
    });
    const aprovados = [
      item(ID_APROVADO_A, "Aprovado Exemplo A", "APROVADO_AGUARDANDO_LIBERACAO"),
      item(ID_LIBERADO_B, "Liberado Exemplo B", "LIBERADO"),
    ];
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), respostasDaFicha(empresa({ afiliadosInteressados: 3 }), chamadas, ROTULOS_TUDO, aprovados)),
      `/empresas/${ID_EMPRESA}`,
    );

    const abaAfiliados = await screen.findByRole("tab", { name: "Afiliados" });
    fireEvent.mouseDown(abaAfiliados, { button: 0 });
    fireEvent.click(abaAfiliados);
    const lista = await screen.findByRole("list", { name: "Afiliados aprovados" });
    // Os dois estados aparecem, cada um com o rótulo em texto (não só cor).
    expect(within(lista).getByRole("link", { name: "Aprovado Exemplo A" })).toHaveAttribute("href", `/leads/${ID_APROVADO_A}`);
    expect(within(lista).getByText("Aprovado, aguardando liberação")).toBeTruthy();
    expect(within(lista).getByRole("link", { name: "Liberado Exemplo B" })).toBeTruthy();
    expect(within(lista).getByText("Liberado")).toBeTruthy();
    expect(lista.textContent).not.toMatch(/@/);
    // A consulta leva a jornada e a conta no corpo do POST, nunca na URL.
    const consulta = chamadas.find((r) => r.caminho === "/atendimento/contatos/busca" && (r.corpo as { contaDirecionadaId?: string }).contaDirecionadaId === ID_EMPRESA);
    expect(consulta?.corpo).toMatchObject({ jornada: "AFILIADO", contaDirecionadaId: ID_EMPRESA });
    expect(consulta?.caminho).toBe("/atendimento/contatos/busca");
  });

  it("aprovados_mostra_quantos_de_quantos", async () => {
    // EXEMPLO FICTÍCIO: 20 aprovados na 1ª página, 25 no total. A lista não pode parecer completa.
    const aprovados = Array.from({ length: 20 }, (_, i) => ({
      leadId: `c${String(i + 1).padStart(7, "0")}-0000-4000-8000-000000000000`,
      nome: `Aprovado Exemplo ${i + 1}`,
      rotuloSecundario: "Cidade Exemplo/RJ",
      conta: "Conta Exemplo",
      oferta: "Oferta Exemplo",
      etapa: { nome: "Novo contato", categoriaBase: "NOVO" },
      responsavel: null,
      ultimaAtividadeEm: "2026-12-05T12:00:00.000Z",
      origem: null,
      situacaoAvaliacao: "APROVADO_AGUARDANDO_LIBERACAO",
    }));
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), respostasDaFicha(empresa({ afiliadosInteressados: 25 }), [], ROTULOS_TUDO, aprovados, 25)),
      `/empresas/${ID_EMPRESA}`,
    );

    const abaAfiliados = await screen.findByRole("tab", { name: "Afiliados" });
    fireEvent.mouseDown(abaAfiliados, { button: 0 });
    fireEvent.click(abaAfiliados);
    expect(await screen.findByRole("list", { name: "Afiliados aprovados" })).toBeTruthy();
    expect(screen.getByText("Mostrando 20 de 25 aprovados.")).toBeTruthy();
  });

  it("aprovados_nao_sao_consultados_sem_a_jornada_afiliado", async () => {
    const chamadas: Requisicao[] = [];
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), respostasDaFicha(empresa(), chamadas, ROTULOS_GESTOR_PARCEIRO)),
      `/empresas/${ID_EMPRESA}`,
    );
    expect(await screen.findByRole("tab", { name: "Compradores" })).toBeTruthy();
    // Sem a aba Afiliados, o bloco de aprovados nem aparece.
    expect(screen.queryByRole("heading", { name: "Aprovados para esta empresa" })).toBeNull();
    // Gestor de parceiro: nenhuma busca com `contaDirecionadaId` sai (aprovados são de afiliados).
    expect(chamadas.some((r) => (r.corpo as { contaDirecionadaId?: string } | undefined)?.contaDirecionadaId !== undefined)).toBe(false);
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
