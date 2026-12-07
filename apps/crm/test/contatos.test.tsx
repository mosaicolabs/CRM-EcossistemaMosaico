import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Requisicao } from "../src/api/cliente";
import { clienteFalso, euCeo, localizacaoDeTeste, renderizarApp, rotasFalsas } from "./ajudas";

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

// EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado real.
const ID_LEAD = "a1111111-1111-4111-8111-111111111111";
const ID_ETAPA = "e5555555-5555-4555-8555-555555555555";
const ID_FUNIL = "d4444444-4444-4444-8444-444444444444";
const semAvisos = { itens: [], total: 0, naoLidos: 0, limite: 10, deslocamento: 0 };
const NOME_LONGO = "Pessoa Exemplo Ficticia com um nome muito, muito longo para a coluna da lista ".repeat(3).trim();

function rotulosDe(escopo: "TUDO" | "CONTAS" | "JORNADA" | "FILAS", jornada: "AFILIADO" | "EMPRESA" | null = null) {
  // Jornadas como o servidor as devolve (`jornadasDoEscopo`): tudo, a carteira, a jornada fixa ou as das filas.
  const jornadas =
    escopo === "TUDO" ? ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] : escopo === "CONTAS" ? ["COMPRADOR_PARCEIRO"] : jornada ? [jornada] : [];
  return {
    escopo,
    jornada,
    jornadas,
    contas: [],
    campanhas: [],
    nichos: [],
    etapas: [{ id: ID_ETAPA, nome: "Novo contato", categoriaBase: "NOVO", funilId: ID_FUNIL, funilNome: "Funil padrão" }],
  };
}

function contato(id: string, nome: string | null, extra: Record<string, unknown> = {}) {
  return {
    leadId: id,
    nome,
    rotuloSecundario: null,
    conta: "Conta Exemplo",
    oferta: "Oferta Exemplo",
    etapa: { nome: "Novo contato", categoriaBase: "NOVO" },
    responsavel: null,
    ultimaAtividadeEm: "2026-12-05T12:00:00.000Z",
    origem: null,
    situacaoAvaliacao: null,
    ...extra,
  };
}

const pagina = (itens: unknown[]) => ({ itens, total: itens.length, pagina: 1 });

describe("contatos (plano 004, Tarefa G)", () => {
  it("busca_vai_no_corpo_e_nao_na_url", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () => pagina([contato(ID_LEAD, "Pessoa Exemplo Ficticia")]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/contatos?jornada=EMPRESA",
    );

    const campo = await screen.findByRole("searchbox", { name: "Buscar" });
    fireEvent.change(campo, { target: { value: "Pessoa Exemplo" } });

    // A espera de 300 ms manda a busca no corpo do POST.
    await waitFor(
      () => expect(chamadas.some((r) => r.metodo === "POST" && (r.corpo as { busca?: string })?.busca === "Pessoa Exemplo")).toBe(true),
      { timeout: 2000 },
    );
    const busca = chamadas.filter((r) => r.metodo === "POST" && (r.corpo as { busca?: string })?.busca !== undefined);
    expect(busca.length).toBeGreaterThan(0);
    // Nunca na URL do caminho nem na query de nenhuma chamada.
    for (const r of chamadas) {
      expect(r.caminho).not.toContain("Pessoa");
      expect(JSON.stringify(r.consulta ?? {})).not.toContain("Pessoa");
    }
    expect(busca.every((r) => r.caminho === "/atendimento/contatos/busca")).toBe(true);
    // A URL da página não guarda a busca (nem depois de digitar).
    expect(window.location.search).not.toContain("Pessoa");
  });

  it("aba_so_das_jornadas_do_perfil", async () => {
    const requisitarPara = (escopo: "TUDO" | "CONTAS" | "JORNADA" | "FILAS", jornada: "AFILIADO" | "EMPRESA" | null = null) =>
      rotasFalsas({
        "GET /atendimento/rotulos-da-fila": () => rotulosDe(escopo, jornada),
        "POST /atendimento/contatos/busca": () => pagina([]),
        "GET /notificacoes/avisos": () => semAvisos,
      });

    // CEO: as três jornadas.
    const ceo = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitarPara("TUDO")), "/contatos");
    expect(await screen.findAllByRole("tab")).toHaveLength(3);
    ceo.unmount();

    // Gestor de parceiro: só compradores de parceiros.
    const euGestorParceiro = { id: "33333333-3333-4333-8333-333333333333", nome: "Gestor Exemplo", perfil: "GESTOR_PARCEIRO" as const, capacidades: ["leads.ver", "leads.trabalhar"] };
    const gp = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), requisitarPara("CONTAS")), "/contatos");
    const abasGp = await screen.findAllByRole("tab");
    expect(abasGp.map((t) => t.textContent)).toEqual(["Compradores de parceiros"]);
    gp.unmount();

    // Gestor de afiliados: só afiliados.
    const euGestorAfiliados = { id: "44444444-4444-4444-8444-444444444444", nome: "Gestor Afiliados", perfil: "GESTOR_AFILIADOS" as const, capacidades: ["leads.ver", "leads.trabalhar"] };
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euGestorAfiliados), requisitarPara("JORNADA", "AFILIADO")), "/contatos");
    const abasGa = await screen.findAllByRole("tab");
    expect(abasGa.map((t) => t.textContent)).toEqual(["Afiliados"]);
  });

  it("nome_ausente_ou_longo_nao_quebra_a_linha", async () => {
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () => pagina([contato(ID_LEAD, null), contato("b2222222-2222-4222-8222-222222222222", NOME_LONGO)]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/contatos?jornada=EMPRESA");

    // Sem nome: texto de fallback, link para a ficha.
    const semNome = await screen.findByRole("link", { name: "Sem nome" });
    expect(semNome).toHaveAttribute("href", `/leads/${ID_LEAD}`);

    // Nome longo: o texto inteiro fica no title e o corte é feito por CSS (truncate), sem quebrar a linha.
    const longo = screen.getByTitle(NOME_LONGO);
    expect(longo.className).toContain("truncate");
    expect(screen.getByRole("link", { name: NOME_LONGO })).toHaveAttribute("href", "/leads/b2222222-2222-4222-8222-222222222222");
  });

  it("busca_volta_para_a_primeira_pagina_ao_digitar", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () => pagina([contato(ID_LEAD, "Pessoa Exemplo Ficticia")]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/contatos?jornada=EMPRESA&pagina=3",
    );

    const campo = await screen.findByRole("searchbox", { name: "Buscar" });
    fireEvent.change(campo, { target: { value: "Pessoa Exemplo" } });
    await waitFor(
      () => expect(chamadas.some((r) => r.metodo === "POST" && (r.corpo as { busca?: string })?.busca === "Pessoa Exemplo")).toBe(true),
      { timeout: 2000 },
    );
    const buscas = chamadas.filter((r) => r.metodo === "POST" && (r.corpo as { busca?: string })?.busca !== undefined);
    expect((buscas[buscas.length - 1]!.corpo as { pagina: number }).pagina).toBe(1);
  });

  it("atendente_ve_so_a_aba_das_suas_filas", async () => {
    const euAtendente = { id: "55555555-5555-4555-8555-555555555555", nome: "Atendente Exemplo", perfil: "ATENDENTE" as const, capacidades: ["leads.ver", "leads.trabalhar"] };
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("FILAS", "EMPRESA"),
      "POST /atendimento/contatos/busca": () => pagina([]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), "/contatos");
    const abas = await screen.findAllByRole("tab");
    expect(abas.map((t) => t.textContent)).toEqual(["Empresas"]);
  });
});

describe("contatos: situação da avaliação (plano 005, Tarefa F)", () => {
  const ID_APROVADO = "c1111111-1111-4111-8111-111111111111";
  const ID_LIBERADO = "c2222222-2222-4222-8222-222222222222";
  const ID_SEM = "c3333333-3333-4333-8333-333333333333";

  it("filtro_situacao_fica_na_url", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () => pagina([]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/contatos?jornada=AFILIADO&situacaoAvaliacao=LIBERADO",
    );

    await waitFor(() => expect(chamadas.some((r) => r.metodo === "POST")).toBe(true));
    const busca = chamadas.filter((r) => r.metodo === "POST").pop()!;
    // O valor da URL segue no corpo do POST; a URL guarda o filtro, nunca a busca por texto.
    expect(busca.corpo).toMatchObject({ jornada: "AFILIADO", situacaoAvaliacao: "LIBERADO" });
    expect(localizacaoDeTeste.search).toContain("situacaoAvaliacao=LIBERADO");
    expect(busca.caminho).toBe("/atendimento/contatos/busca");
  });

  it("filtro_situacao_ignora_valor_que_nao_existe", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () => pagina([]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/contatos?jornada=AFILIADO&situacaoAvaliacao=INVENTADA",
    );

    await waitFor(() => expect(chamadas.some((r) => r.metodo === "POST")).toBe(true));
    const busca = chamadas.filter((r) => r.metodo === "POST").pop()!;
    expect(busca.corpo).not.toHaveProperty("situacaoAvaliacao");
  });

  it("situacao_aparece_na_coluna_so_na_aba_afiliados", async () => {
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("TUDO"),
      "POST /atendimento/contatos/busca": () =>
        pagina([
          contato(ID_APROVADO, "Pessoa Aprovada Exemplo", { rotuloSecundario: "Cidade Exemplo/RJ", situacaoAvaliacao: "APROVADO_AGUARDANDO_LIBERACAO" }),
          contato(ID_LIBERADO, "Pessoa Liberada Exemplo", { rotuloSecundario: "Cidade Exemplo/RJ", situacaoAvaliacao: "LIBERADO" }),
          contato(ID_SEM, "Pessoa Sem Avaliacao Exemplo", { rotuloSecundario: "Cidade Exemplo/RJ", situacaoAvaliacao: "SEM_AVALIACAO" }),
        ]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/contatos?jornada=AFILIADO");

    // Cada situação aparece com o rótulo em texto, junto do ícone.
    expect((await screen.findAllByText("Aprovado, aguardando liberação")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Liberado").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sem avaliação").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Situação da avaliação").length).toBeGreaterThan(0);
  });

  it("compradores_nao_recebem_afiliados", async () => {
    const chamadas: Requisicao[] = [];
    const euGestorParceiro = { id: "33333333-3333-4333-8333-333333333333", nome: "Gestor Exemplo", perfil: "GESTOR_PARCEIRO" as const, capacidades: ["leads.ver", "leads.trabalhar"] };
    // EXEMPLO FICTÍCIO: o servidor responde pela jornada pedida. Se o cliente pedisse AFILIADO, o
    // afiliado apareceria na aba; a asserção abaixo pega esse vazamento.
    const ID_COMPRADOR = "c7777777-7777-4777-8777-777777777777";
    const ID_AFILIADO = "c8888888-8888-4888-8888-888888888888";
    const requisitar = rotasFalsas({
      "GET /atendimento/rotulos-da-fila": () => rotulosDe("CONTAS"),
      "POST /atendimento/contatos/busca": (r) => {
        const jornada = (r.corpo as { jornada?: string }).jornada;
        if (jornada === "AFILIADO") return pagina([contato(ID_AFILIADO, "Afiliado Exemplo", { situacaoAvaliacao: "LIBERADO" })]);
        return pagina([contato(ID_COMPRADOR, "Comprador Exemplo")]);
      },
      "GET /notificacoes/avisos": () => semAvisos,
    });
    // Mesmo com filtros de afiliado na URL, a aba de compradores não manda nada de afiliado.
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/contatos?jornada=COMPRADOR_PARCEIRO&situacaoAvaliacao=LIBERADO&frente=radio",
    );

    // O comprador aparece; o afiliado (que o servidor devolveria para AFILIADO) não.
    expect(await screen.findByRole("link", { name: "Comprador Exemplo" })).toHaveAttribute("href", `/leads/${ID_COMPRADOR}`);
    expect(screen.queryByText("Afiliado Exemplo")).toBeNull();
    expect(screen.queryByRole("link", { name: "Afiliado Exemplo" })).toBeNull();
    expect(screen.queryAllByText("Situação da avaliação")).toHaveLength(0);

    const buscas = chamadas.filter((r) => r.caminho === "/atendimento/contatos/busca");
    expect(buscas.length).toBeGreaterThan(0);
    for (const b of buscas) {
      expect(b.corpo).toMatchObject({ jornada: "COMPRADOR_PARCEIRO" });
      expect(b.corpo).not.toHaveProperty("situacaoAvaliacao");
      expect(b.corpo).not.toHaveProperty("frente");
      expect(b.corpo).not.toHaveProperty("contaDirecionadaId");
    }
  });
});
