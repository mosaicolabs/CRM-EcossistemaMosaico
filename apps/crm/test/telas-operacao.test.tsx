import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApi, type Requisicao } from "../src/api/cliente";
import { clienteFalso, euAtendente, pagina, renderizarApp, rotasFalsas } from "./ajudas";
import { ID_AVISO, ID_CONEXAO, SocketFalso, tokenFalso } from "./socket-falso";

const clerk = vi.hoisted(() => ({
  estado: { isLoaded: true, isSignedIn: true, signOut: vi.fn(), getToken: vi.fn() },
}));

vi.mock("@clerk/react", () => ({
  useAuth: () => clerk.estado,
  SignIn: () => <div data-testid="clerk-entrar" />,
}));

beforeEach(() => {
  clerk.estado.isSignedIn = true;
  SocketFalso.criados = [];
});

// EXEMPLO FICTÍCIO: ids e nomes de teste, sem dado real.
const ID_LEAD_A = "a1111111-1111-4111-8111-111111111111";
const ID_LEAD_B = "b2222222-2222-4222-8222-222222222222";
const ID_TAREFA = "c3333333-3333-4333-8333-333333333333";
const ID_FUNIL = "d4444444-4444-4444-8444-444444444444";
const ID_ETAPA_NOVO = "e5555555-5555-4555-8555-555555555555";
const ID_ETAPA_GANHO = "f6666666-6666-4666-8666-666666666666";
const ID_CONTA = "17777777-7777-4777-8777-777777777777";

function lead(id: string, nome: string, prazoEstourado: boolean) {
  return {
    id,
    jornada: "EMPRESA",
    contaId: ID_CONTA,
    ofertaId: ID_CONTA,
    campanhaId: null,
    nichoId: null,
    funilId: ID_FUNIL,
    etapaId: ID_ETAPA_NOVO,
    categoriaBase: "NOVO",
    estado: "ABERTO",
    responsavelId: euAtendente.id,
    filaId: null,
    naReserva: false,
    nome,
    morno: false,
    criadoEm: "2026-12-04T12:00:00.000Z",
    tarefa: { id: ID_TAREFA, tipo: "PROXIMA_ACAO", descricao: "Primeiro contato", vencimento: "2026-12-04T12:30:00.000Z", prazoEstourado },
  };
}

const funil = {
  id: ID_FUNIL,
  nome: "Funil padrão",
  escopo: "PADRAO",
  contaId: null,
  campanhaId: null,
  etapas: [
    { id: ID_ETAPA_NOVO, funilId: ID_FUNIL, nome: "Novo", categoriaBase: "NOVO", ordem: 0, exemploFicticio: true },
    { id: ID_ETAPA_GANHO, funilId: ID_FUNIL, nome: "Ganho", categoriaBase: "GANHO", ordem: 1, exemploFicticio: true },
  ],
};

const tarefaAberta = {
  id: ID_TAREFA,
  leadId: ID_LEAD_A,
  tipo: "PROXIMA_ACAO",
  descricao: "Primeiro contato",
  vencimento: "2026-12-04T12:30:00.000Z",
  estado: "ABERTA",
  prazoEstouradoEm: null,
  encerradaEm: null,
  criadoEm: "2026-12-04T12:00:00.000Z",
};

const ficha = {
  lead: lead(ID_LEAD_A, "Pessoa Exemplo Ficticio", false),
  motivoPerda: null,
  contato: { telefone: "5521900000000", email: null },
  detalhes: { jornada: "EMPRESA", nome: "Pessoa Exemplo Ficticio", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" },
  atribuicoes: [],
  tarefaAberta,
  possivelMesmoContato: { visiveis: [ID_LEAD_B], haOutrosRelacionados: false },
  entregueEm: null,
  controleEtapa: "MOSAICO",
};

const ID_CONTA_B = "18888888-8888-4888-8888-888888888888";

const euGestorParceiro = {
  id: "33333333-3333-4333-8333-333333333333",
  nome: "Gestor Exemplo Ficticio",
  perfil: "GESTOR_PARCEIRO" as const,
  capacidades: ["leads.ver", "leads.trabalhar", "painel.ver"],
};

/** Rótulos da fila como a API devolve para quem tem a visibilidade (EXEMPLO FICTÍCIO). */
function rotulos(escopo: "FILAS" | "CONTAS", contas: { id: string; nome: string }[]) {
  return {
    escopo,
    jornada: null,
    jornadas: ["EMPRESA"],
    contas,
    campanhas: [],
    nichos: [],
    etapas: [
      { id: ID_ETAPA_NOVO, nome: "Novo contato", categoriaBase: "NOVO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
      { id: ID_ETAPA_GANHO, nome: "Ganho", categoriaBase: "GANHO", funilId: ID_FUNIL, funilNome: "Funil padrão" },
    ],
  };
}

const semAvisos = { itens: [], total: 0, naoLidos: 0, limite: 10, deslocamento: 0 };

describe("telas de operação", () => {
  it("fila_filtra_por_prazo_estourado", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/leads": (r) =>
        r.consulta?.prazoEstourado === "true"
          ? pagina([lead(ID_LEAD_B, "Lead Atrasado Ficticio", true)])
          : pagina([lead(ID_LEAD_A, "Lead Em Dia Ficticio", false), lead(ID_LEAD_B, "Lead Atrasado Ficticio", true)]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euAtendente), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/leads",
    );

    const tabela = await screen.findByRole("table", { name: "Fila de leads" });
    expect(within(tabela).getByRole("link", { name: "Lead Em Dia Ficticio" })).toBeInTheDocument();
    expect(within(tabela).getByRole("link", { name: "Lead Atrasado Ficticio" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Só prazo vencido" }));

    await waitFor(() => expect(screen.queryByRole("link", { name: "Lead Em Dia Ficticio" })).not.toBeInTheDocument());
    const filtrada = await screen.findByRole("table", { name: "Fila de leads" });
    expect(within(filtrada).getByRole("link", { name: "Lead Atrasado Ficticio" })).toBeInTheDocument();
    expect(within(filtrada).getByText("Prazo vencido")).toBeInTheDocument();

    const ultima = chamadas.filter((c) => c.caminho === "/atendimento/leads").at(-1);
    expect(ultima?.consulta).toMatchObject({ prazoEstourado: "true", deslocamento: 0 });
    // na consulta só vão filtros fixos e ids: nada de nome
    expect(JSON.stringify(ultima?.consulta)).not.toContain("Ficticio");
  });

  it("fila_mostra_filtros_e_seletor_de_conta_d7_dentro_da_visibilidade", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/leads": () => pagina([lead(ID_LEAD_A, "Lead Em Dia Ficticio", false)]),
      "GET /atendimento/rotulos-da-fila": () =>
        rotulos("CONTAS", [
          { id: ID_CONTA, nome: "Conta Alfa Ficticia" },
          { id: ID_CONTA_B, nome: "Conta Beta Ficticia" },
        ]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euGestorParceiro), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/leads",
    );

    const tabela = await screen.findByRole("table", { name: "Fila de leads" });
    // nomes de conta e etapa, não "—", para quem tem a visibilidade
    expect(await within(tabela).findByRole("cell", { name: "Conta Alfa Ficticia" })).toBeInTheDocument();
    expect(within(tabela).getByRole("cell", { name: "Novo contato" })).toBeInTheDocument();

    const seletor = screen.getByRole("combobox", { name: "Conta" });
    const opcoesConta = within(seletor)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(opcoesConta).toEqual(["Todas", "Conta Alfa Ficticia", "Conta Beta Ficticia"]);
    expect(screen.getByRole("combobox", { name: "Etapa" })).toBeInTheDocument();
    // sem catálogo nem funis de configuração: só a rota recortada pela visibilidade
    expect(chamadas.some((c) => c.caminho.startsWith("/catalogo") || c.caminho.startsWith("/atendimento/funis"))).toBe(false);

    fireEvent.change(seletor, { target: { value: ID_CONTA_B } });
    await waitFor(() => {
      const ultima = chamadas.filter((c) => c.caminho === "/atendimento/leads").at(-1);
      expect(ultima?.consulta).toMatchObject({ contaId: ID_CONTA_B });
    });
  });

  it("fila_do_atendente_com_uma_conta_sem_seletor_e_com_etapa", async () => {
    const requisitar = rotasFalsas({
      "GET /atendimento/leads": () => pagina([lead(ID_LEAD_A, "Lead Em Dia Ficticio", false)]),
      "GET /atendimento/rotulos-da-fila": () => rotulos("FILAS", [{ id: ID_CONTA, nome: "Conta Alfa Ficticia" }]),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), "/leads");

    const tabela = await screen.findByRole("table", { name: "Fila de leads" });
    expect(await within(tabela).findByRole("cell", { name: "Conta Alfa Ficticia" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Conta" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Etapa" })).toBeInTheDocument();
  });

  it("concluir_tarefa_exige_proxima_na_tela", async () => {
    const concluir = vi.fn((r: Requisicao) => ({ concluida: { ...tarefaAberta, estado: "CONCLUIDA" }, proxima: { ...tarefaAberta, id: ID_LEAD_B, descricao: (r.corpo as { proxima: { descricao: string } }).proxima.descricao } }));
    const requisitar = rotasFalsas({
      [`GET /atendimento/leads/${ID_LEAD_A}`]: () => ficha,
      [`GET /atendimento/leads/${ID_LEAD_A}/funil`]: () => funil,
      [`GET /atendimento/leads/${ID_LEAD_A}/linha-do-tempo`]: () => ({ leadId: ID_LEAD_A, itens: [] }),
      [`POST /atendimento/tarefas/${ID_TAREFA}/concluir`]: concluir,
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), `/leads/${ID_LEAD_A}`);

    expect(await screen.findByRole("heading", { name: "Lead: Pessoa Exemplo Ficticio" })).toBeInTheDocument();
    // serviço com o nome oficial, não o código do formulário
    expect(screen.getByText("Não sei")).toBeInTheDocument();
    expect(screen.queryByText("nao-sei")).not.toBeInTheDocument();
    // aviso "possível mesmo contato": só um link, sem fundir
    const nota = screen.getByRole("note", { name: "Possível mesmo contato" });
    expect(within(nota).getByRole("link", { name: /Abrir registro relacionado/ })).toHaveAttribute("href", `/leads/${ID_LEAD_B}`);

    const form = screen.getByRole("form", { name: "Concluir tarefa" });
    fireEvent.click(within(form).getByRole("button", { name: "Concluir tarefa" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Informe a próxima ação: descrição e vencimento.");
    expect(concluir).not.toHaveBeenCalled();

    // só a descrição ainda não basta
    fireEvent.change(within(form).getByLabelText("Próxima ação"), { target: { value: "Ligar de novo" } });
    fireEvent.click(within(form).getByRole("button", { name: "Concluir tarefa" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Informe a próxima ação");
    expect(concluir).not.toHaveBeenCalled();

    fireEvent.change(within(form).getByLabelText("Vencimento (horário de Brasília)"), { target: { value: "2099-01-10T10:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Concluir tarefa" }));
    await waitFor(() => expect(concluir).toHaveBeenCalledTimes(1));
    expect(concluir.mock.calls[0]?.[0].corpo).toEqual({ proxima: { descricao: "Ligar de novo", vencimento: "2099-01-10T10:00:00-03:00" } });
    expect(await screen.findByText("Tarefa concluída.")).toBeInTheDocument();
  });

  it("concluir_tarefa_com_clique_duplo_envia_uma_vez_e_erro_do_servidor_recebe_foco", async () => {
    const concluir = vi.fn(async () => {
      await new Promise((res) => setTimeout(res, 20));
      throw new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "texto do servidor", requestId: "r", motivo: "TAREFA_JA_ENCERRADA" });
    });
    const requisitar = rotasFalsas({
      [`GET /atendimento/leads/${ID_LEAD_A}`]: () => ficha,
      [`GET /atendimento/leads/${ID_LEAD_A}/funil`]: () => funil,
      [`GET /atendimento/leads/${ID_LEAD_A}/linha-do-tempo`]: () => ({ leadId: ID_LEAD_A, itens: [] }),
      [`POST /atendimento/tarefas/${ID_TAREFA}/concluir`]: concluir,
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), `/leads/${ID_LEAD_A}`);
    await screen.findByRole("heading", { name: "Lead: Pessoa Exemplo Ficticio" });

    const form = screen.getByRole("form", { name: "Concluir tarefa" });
    fireEvent.change(within(form).getByLabelText("Próxima ação"), { target: { value: "Ligar de novo" } });
    fireEvent.change(within(form).getByLabelText("Vencimento (horário de Brasília)"), { target: { value: "2099-01-10T10:00" } });
    const botao = within(form).getByRole("button", { name: "Concluir tarefa" });
    fireEvent.click(botao);
    fireEvent.click(botao);
    const alerta = await within(form).findByRole("alert");
    expect(alerta).toHaveTextContent("A tarefa já foi encerrada");
    expect(alerta).not.toHaveTextContent("texto do servidor");
    await waitFor(() => expect(alerta).toHaveFocus());
    expect(concluir).toHaveBeenCalledTimes(1);
  });

  it("minhas_tarefas_disponibilidade_falha_vira_toast_amigavel", async () => {
    const requisitar = rotasFalsas({
      "GET /atendimento/eu": () => ({ usuarioId: euAtendente.id, disponivel: true, horarioTrabalho: null }),
      "PUT /atendimento/eu/disponibilidade": () => {
        throw new ErroApi({ status: 403, codigo: "SEM_PERMISSAO", mensagem: "texto do servidor", requestId: "r" });
      },
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), "/tarefas");
    const botao = await screen.findByRole("button", { name: "Ficar indisponível" });
    fireEvent.click(botao);
    expect(await screen.findByText("Você não tem acesso a esta ação")).toBeInTheDocument();
    expect(screen.queryByText(/texto do servidor/)).not.toBeInTheDocument();
  });

  it("minhas_tarefas_em_tabela_com_link_para_o_lead_e_pagina_na_url", async () => {
    const descricao = "Ligar para confirmar o interesse e combinar a próxima conversa com calma (EXEMPLO FICTÍCIO)";
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/eu": () => ({ usuarioId: euAtendente.id, disponivel: true, horarioTrabalho: null }),
      "GET /atendimento/tarefas/minhas-do-dia": () => ({
        itens: [
          {
            tarefa: { id: ID_TAREFA, tipo: "PROXIMA_ACAO", descricao, vencimento: "2026-12-06T15:00:00.000Z", prazoEstourado: true },
            lead: { id: ID_LEAD_A, jornada: "EMPRESA", contaId: ID_CONTA, etapaId: ID_ETAPA_NOVO, nome: null },
          },
        ],
        total: 25,
        limite: 20,
        deslocamento: 20,
      }),
      "GET /notificacoes/avisos": () => semAvisos,
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euAtendente), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/tarefas?pagina=2",
    );
    const tabela = await screen.findByRole("table", { name: "Tarefas de hoje" });
    expect(within(tabela).getByText(descricao)).toHaveAttribute("title", descricao);
    expect(within(tabela).getByRole("link", { name: "Abrir o lead sem nome" })).toHaveAttribute("href", `/leads/${ID_LEAD_A}`);
    expect(within(tabela).getByText("Prazo vencido")).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === "/atendimento/tarefas/minhas-do-dia")?.consulta).toEqual({ limite: 20, deslocamento: 20 });
    expect(within(screen.getByRole("navigation", { name: "Paginação" })).getByText(/21–25 de 25/)).toBeInTheDocument();
  });

  it("aviso_novo_aparece_sem_recarregar", async () => {
    let comAviso = false;
    const listarAvisos = vi.fn(() =>
      comAviso
        ? {
            itens: [{ id: ID_AVISO, tipo: "LEAD_ATRIBUIDO", canal: "CRM", leadId: ID_LEAD_A, criadoEm: "2026-12-04T12:00:00.000Z", lidoEm: null }],
            total: 1,
            naoLidos: 1,
            limite: 10,
            deslocamento: 0,
          }
        : semAvisos,
    );
    const token = tokenFalso(Math.floor(Date.now() / 1000) + 60);
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euAtendente), rotasFalsas({ "GET /notificacoes/avisos": listarAvisos })),
      "/inicio",
      {
        url: "ws://127.0.0.1:3333/api/crm/v1/tempo-real",
        obterToken: async () => token,
        criarSocket: (url) => new SocketFalso(url),
      },
    );

    expect(await screen.findByRole("button", { name: "Avisos, nenhum não lido" })).toBeInTheDocument();
    await waitFor(() => expect(SocketFalso.criados).toHaveLength(1));
    const socket = SocketFalso.ultimo();
    expect(socket.url).not.toContain(token);
    act(() => socket.abrir());
    expect(socket.enviados).toEqual([{ tipo: "autenticar", token }]);
    act(() => socket.receber({ tipo: "autenticado", id: ID_CONEXAO }));

    // chega um aviso pelo canal (só tipo e id); a tela relê a API, sem recarregar a página
    comAviso = true;
    act(() => socket.receber({ tipo: "aviso", id: ID_AVISO }));

    const sino = await screen.findByRole("button", { name: "Avisos, 1 não lido" });
    expect(screen.getByRole("status")).toHaveTextContent("Novo aviso: 1 não lido.");
    expect(SocketFalso.criados).toHaveLength(1);

    fireEvent.click(sino);
    const painel = screen.getByRole("region", { name: "Avisos" });
    expect(within(painel).getByRole("link", { name: /Lead novo atribuído a você/ })).toHaveAttribute("href", `/leads/${ID_LEAD_A}`);
    fireEvent.keyDown(painel, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Avisos" })).not.toBeInTheDocument();
    expect(sino).toHaveFocus();

    // clique fora fecha
    fireEvent.click(sino);
    expect(screen.getByRole("region", { name: "Avisos" })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "Avisos" })).not.toBeInTheDocument();

    // foco que sai do sino e do painel fecha
    fireEvent.click(sino);
    const fora = screen.getAllByRole("link")[0]!;
    fireEvent.blur(sino, { relatedTarget: fora });
    expect(screen.queryByRole("region", { name: "Avisos" })).not.toBeInTheDocument();
  });
});
