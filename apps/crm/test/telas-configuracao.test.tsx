import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApi, type Requisicao } from "../src/api/cliente";
import { clienteFalso, euAtendente, euCeo, pagina, renderizarApp, rotasFalsas } from "./ajudas";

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

const ID_CHAVE = "33333333-3333-4333-8333-333333333333";
const ID_FILA = "44444444-4444-4444-8444-444444444444";

const chaveInativa = {
  id: ID_CHAVE,
  valor: "frm_exemplo_ficticio",
  rotulo: "Formulário de teste",
  jornada: "EMPRESA",
  contaId: "55555555-5555-4555-8555-555555555555",
  ofertaId: "66666666-6666-4666-8666-666666666666",
  campanhaId: null,
  nichoId: null,
  filaId: ID_FILA,
  estado: "INATIVA",
  ativadaEm: null,
};

const filaSemPrazo = {
  id: ID_FILA,
  nome: "Fila de empresas",
  reserva: false,
  jornada: "EMPRESA",
  contas: [],
  horario: [{ dia: 1, inicio: "08:00", fim: "18:00" }],
  prazoPrimeiroContatoMin: null,
  estado: "INATIVA",
  autoRedistribuir: false,
};

/** Abre o menu de ações da linha (⋯) pelo teclado e escolhe uma ação. */
async function escolherNaLinha(tabela: HTMLElement, item: string, acao: string) {
  const gatilho = within(tabela).getByRole("button", { name: `Ações de ${item}` });
  act(() => gatilho.focus());
  fireEvent.keyDown(gatilho, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: acao }));
}

describe("telas de configuração", () => {
  it("ativar_chave_mostra_erro_sem_responsavel", async () => {
    const ativar = vi.fn(() => {
      throw new ErroApi({
        status: 409,
        codigo: "FILA_SEM_RESPONSAVEL",
        mensagem: "A chave só pode ser ativada com uma fila que tenha responsável ativo.",
        requestId: "req-1",
      });
    });
    const requisitar = rotasFalsas({
      "GET /catalogo/chaves": () => pagina([chaveInativa]),
      [`POST /catalogo/chaves/${ID_CHAVE}/ativar`]: ativar,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");

    const tabela = await screen.findByRole("table", { name: "Chaves de formulário" });
    await escolherNaLinha(tabela, "Formulário de teste", "Ativar");

    // Toast com texto do catálogo; a mensagem do servidor nunca aparece.
    expect(await screen.findByText("Não deu para ativar a chave")).toBeInTheDocument();
    expect(screen.getByText(/A fila ainda não tem quem atenda/)).toBeInTheDocument();
    expect(screen.queryByText(/só pode ser ativada com uma fila/)).not.toBeInTheDocument();
    expect(ativar).toHaveBeenCalledTimes(1);
    // o código técnico não aparece cru para a pessoa
    expect(screen.queryByText(/FILA_SEM_RESPONSAVEL/)).not.toBeInTheDocument();
    expect(within(tabela).getByText("Inativa")).toBeInTheDocument();
  });

  it("erro_de_acao_na_linha_vira_um_toast_so_mesmo_com_clique_duplo", async () => {
    const ativar = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 30));
      throw new ErroApi({ status: 500, codigo: "INTERNO", mensagem: "SQL xyz", requestId: "req-1" });
    });
    const requisitar = rotasFalsas({
      "GET /catalogo/chaves": () => pagina([chaveInativa]),
      [`POST /catalogo/chaves/${ID_CHAVE}/ativar`]: ativar,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");

    const tabela = await screen.findByRole("table", { name: "Chaves de formulário" });
    // Escolhe "Ativar" duas vezes enquanto a primeira requisição ainda corre.
    await escolherNaLinha(tabela, "Formulário de teste", "Ativar");
    await escolherNaLinha(tabela, "Formulário de teste", "Ativar");
    expect(await screen.findByText("Tivemos um problema do nosso lado")).toBeInTheDocument();
    expect(screen.getAllByText("Tivemos um problema do nosso lado")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Copiar código para o suporte" })).toBeInTheDocument();
    expect(screen.queryByText(/SQL|xyz/)).not.toBeInTheDocument();
    expect(ativar).toHaveBeenCalledTimes(1);
  });

  it("excluir_pede_confirmacao_em_dialogo_e_nao_chama_a_api_ao_cancelar", async () => {
    const remover = vi.fn(() => undefined);
    const requisitar = rotasFalsas({
      "GET /catalogo/chaves": () => pagina([chaveInativa]),
      [`DELETE /catalogo/chaves/${ID_CHAVE}`]: remover,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");

    const tabela = await screen.findByRole("table", { name: "Chaves de formulário" });
    await escolherNaLinha(tabela, "Formulário de teste", "Excluir");
    const dialogo = await screen.findByRole("alertdialog");
    expect(within(dialogo).getByText("Esta ação não pode ser desfeita.", { exact: false })).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(remover).not.toHaveBeenCalled();

    await escolherNaLinha(tabela, "Formulário de teste", "Excluir");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(remover).toHaveBeenCalledTimes(1));
  });

  it("falha_ao_carregar_mostra_alerta_amigavel_com_tentar_de_novo", async () => {
    const requisitar = rotasFalsas({
      "GET /catalogo/chaves": () => {
        throw new ErroApi({ status: 503, codigo: "INDISPONIVEL", mensagem: "pg: connection refused", requestId: "req-9" });
      },
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");
    expect(await screen.findByText("O serviço está indisponível")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByText(/pg:|refused/)).not.toBeInTheDocument();
  });

  it("fila_sem_prazo_mostra_bloqueio", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({
      "GET /atendimento/filas": () => pagina([filaSemPrazo]),
      [`GET /atendimento/filas/${ID_FILA}/membros`]: () => ({ itens: [] }),
    });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      `/configuracao/filas/${ID_FILA}`,
    );

    expect(await screen.findByRole("heading", { name: "Fila: Fila de empresas" })).toBeInTheDocument();
    const bloqueio = screen.getByText(/Esta fila não pode ser ativada\. Falta definir: prazo de primeiro contato\./);
    const ativar = screen.getByRole("button", { name: "Ativar fila" });
    expect(ativar).toBeDisabled();
    expect(ativar).toHaveAccessibleDescription(bloqueio.closest("p")?.textContent ?? "");
    fireEvent.click(ativar);
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);
  });

  it("menu_mostra_configuracao_so_para_ceo", async () => {
    const { unmount } = renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo)), "/inicio");
    const menuCeo = await screen.findByRole("navigation", { name: "Menu principal" });
    expect(within(menuCeo).getByText("Configuração")).toBeInTheDocument();
    for (const item of ["Contas", "Ofertas", "Campanhas", "Nichos", "Landings", "Chaves de formulário", "Filas", "Funis", "Usuários"]) {
      expect(within(menuCeo).getByRole("link", { name: item })).toBeInTheDocument();
    }
    unmount();

    const requisitar = vi.fn(rotasFalsas({}));
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euAtendente), requisitar), "/configuracao/chaves");
    const menu = await screen.findByRole("navigation", { name: "Menu principal" });
    expect(within(menu).getAllByRole("link").map((l) => l.textContent)).toEqual(["Início", "Fila de leads", "Minhas tarefas", "Contatos"]);
    expect(within(menu).queryByText("Configuração")).not.toBeInTheDocument();
    // entrar direto pela URL também não mostra a tela nem chama a API de configuração
    expect(screen.getByText("Sem permissão para esta área.")).toBeInTheDocument();
    // (o sino de avisos chama /notificacoes; nada de /catalogo)
    expect(requisitar.mock.calls.filter(([r]) => r.caminho.startsWith("/catalogo"))).toEqual([]);
  });

  it("carteira_do_gestor_oferece_so_contas_de_parceiro", async () => {
    const ID_GESTOR = "77777777-7777-4777-8777-777777777777";
    const interna = { id: "88888888-8888-4888-8888-888888888888", tipo: "INTERNA", nome: "Mosaico", nivelPortal: null, codigoFrente: null };
    const parceira = { id: "99999999-9999-4999-8999-999999999999", tipo: "PARCEIRO", nome: "Canella & Santos", nivelPortal: null, codigoFrente: null };
    const gestor = { id: ID_GESTOR, nome: "Gestora Exemplo", email: "gestora@exemplo.test", perfil: "GESTOR_PARCEIRO", estado: "ATIVO", contas: [interna.id] };
    const salvar = vi.fn(() => ({ ...gestor, contas: [parceira.id] }));
    const requisitar = rotasFalsas({
      "GET /usuarios": () => pagina([gestor]),
      "GET /catalogo/contas": () => pagina([interna, parceira]),
      [`PATCH /usuarios/${ID_GESTOR}/contas`]: salvar,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/usuarios");

    const tabela = await screen.findByRole("table", { name: "Usuários" });
    await escolherNaLinha(tabela, "Gestora Exemplo", "Contas da carteira");
    const grupo = await screen.findByRole("group", { name: "Contas da carteira" });
    expect(within(grupo).getByRole("checkbox", { name: "Canella & Santos" })).toBeInTheDocument();
    expect(within(grupo).queryByRole("checkbox", { name: "Mosaico" })).not.toBeInTheDocument();
    // a carteira antiga com a conta interna é corrigida ao salvar: só vão contas de parceiro
    fireEvent.click(within(grupo).getByRole("checkbox", { name: "Canella & Santos" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar contas" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    const [r] = salvar.mock.calls[0] as unknown as [Requisicao];
    expect(r.corpo).toEqual({ contas: [parceira.id] });
  });

  it("erro_de_formulario_aparece_inline_com_texto_do_catalogo", async () => {
    const convidar = vi.fn(() => {
      throw new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "Já existe um usuário com este e-mail.", requestId: "r", motivo: "EMAIL_JA_CADASTRADO" });
    });
    const requisitar = rotasFalsas({ "POST /usuarios/convites": convidar });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/usuarios");

    fireEvent.click(await screen.findByRole("button", { name: "Convidar usuário" }));
    await screen.findByRole("dialog", { name: "Convidar usuário" });
    fireEvent.change(await screen.findByLabelText(/Nome/), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: "ana@exemplo.test" } });
    fireEvent.change(screen.getByLabelText(/Perfil/), { target: { value: "ATENDENTE" } });
    fireEvent.click(screen.getByRole("button", { name: "Convidar" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Esse e-mail já tem cadastro");
    expect(alerta).not.toHaveTextContent("Já existe um usuário com este e-mail.");
  });

  it("formulario_com_clique_duplo_envia_uma_vez_e_foca_o_primeiro_campo_invalido", async () => {
    const criar = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return {};
    });
    const requisitar = rotasFalsas({ "POST /catalogo/contas": criar });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/contas");

    // Lista vazia: a ação principal fica no estado vazio e abre o painel de criação.
    const novaConta = await screen.findByRole("button", { name: "Nova conta" });
    expect(screen.getByText("Nenhum registro em contas.")).toBeInTheDocument();
    fireEvent.click(novaConta);
    const painel = await screen.findByRole("dialog", { name: "Nova conta" });
    const enviar = within(painel).getByRole("button", { name: "Criar" });
    // vazio: o foco vai ao primeiro campo com problema e nada é enviado
    fireEvent.click(enviar);
    await waitFor(() => expect(screen.getByLabelText(/Nome/)).toHaveFocus());
    expect(criar).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nome/), { target: { value: "Conta Ficticia" } });
    fireEvent.change(screen.getByLabelText(/Tipo/), { target: { value: "PARCEIRO" } });
    fireEvent.click(enviar);
    fireEvent.click(enviar);
    await waitFor(() => expect(criar).toHaveBeenCalledTimes(1));
  });

  it("falha_ao_carregar_usuarios_da_carteira_mostra_alerta_com_tentar_de_novo", async () => {
    const requisitar = rotasFalsas({
      "GET /atendimento/filas": () => pagina([filaSemPrazo]),
      [`GET /atendimento/filas/${ID_FILA}/membros`]: () => ({ itens: [] }),
      "GET /usuarios": () => {
        throw new ErroApi({ status: 503, codigo: "INDISPONIVEL", mensagem: "pg", requestId: "r" });
      },
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), `/configuracao/filas/${ID_FILA}`);
    expect(await screen.findByText("O serviço está indisponível")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("filtro_da_url_chega_na_api_e_lixo_na_url_nao", async () => {
    const chamadas: Requisicao[] = [];
    const requisitar = rotasFalsas({ "GET /catalogo/chaves": () => pagina([{ ...chaveInativa, estado: "ATIVA", ativadaEm: "2026-12-01T10:00:00.000Z" }]) });
    renderizarApp(
      clienteFalso(vi.fn().mockResolvedValue(euCeo), async (r) => {
        chamadas.push(r);
        return requisitar(r);
      }),
      "/configuracao/chaves?estado=ATIVA&ofertaId=ana%40exemplo.test&pagina=2",
    );
    await screen.findByRole("button", { name: /Estado/ });
    await waitFor(() => expect(chamadas.some((c) => c.caminho === "/catalogo/chaves" && c.consulta?.estado === "ATIVA")).toBe(true));
    const lista = chamadas.filter((c) => c.caminho === "/catalogo/chaves" && c.consulta?.estado === "ATIVA");
    expect(lista[0]?.consulta).toEqual({ estado: "ATIVA", limite: 50, deslocamento: 50 });
    expect(chamadas.some((c) => JSON.stringify(c.consulta ?? {}).includes("exemplo"))).toBe(false);
    expect(screen.getByRole("button", { name: /Estado/ })).toHaveTextContent("Ativa");
  });

  it("editar_abre_painel_lateral_com_os_valores", async () => {
    const alterar = vi.fn(() => ({ ...chaveInativa, rotulo: "Novo rótulo" }));
    const requisitar = rotasFalsas({ "GET /catalogo/chaves": () => pagina([chaveInativa]), [`PATCH /catalogo/chaves/${ID_CHAVE}`]: alterar });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");
    const tabela = await screen.findByRole("table", { name: "Chaves de formulário" });
    await escolherNaLinha(tabela, "Formulário de teste", "Editar");
    const painel = await screen.findByRole("dialog", { name: "Editar Formulário de teste" });
    const campo = within(painel).getByLabelText(/Rótulo/);
    expect(campo).toHaveValue("Formulário de teste");
    fireEvent.change(campo, { target: { value: "Novo rótulo" } });
    fireEvent.click(within(painel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(alterar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar Formulário de teste" })).not.toBeInTheDocument());
  });
});
