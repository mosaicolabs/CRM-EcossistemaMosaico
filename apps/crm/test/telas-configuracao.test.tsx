import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
    fireEvent.click(within(tabela).getByRole("button", { name: "Ativar Formulário de teste" }));

    const alerta = await screen.findByText(/a fila escolhida não tem responsável disponível/);
    expect(alerta.closest("[role=alert]")).toHaveTextContent('Chave "Formulário de teste":');
    expect(ativar).toHaveBeenCalledTimes(1);
    // o código técnico não aparece cru para a pessoa
    expect(screen.queryByText(/FILA_SEM_RESPONSAVEL/)).not.toBeInTheDocument();
    expect(within(tabela).getByText("Inativa")).toBeInTheDocument();
  });

  it("erro_de_acao_na_linha_recebe_foco_e_rola_ate_a_vista", async () => {
    const rolar = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = rolar;
    const requisitar = rotasFalsas({
      "GET /catalogo/chaves": () => pagina([chaveInativa]),
      [`POST /catalogo/chaves/${ID_CHAVE}/ativar`]: () => {
        throw new ErroApi({ status: 409, codigo: "FILA_SEM_RESPONSAVEL", mensagem: "x", requestId: "req-1" });
      },
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/chaves");

    const tabela = await screen.findByRole("table", { name: "Chaves de formulário" });
    fireEvent.click(within(tabela).getByRole("button", { name: "Ativar Formulário de teste" }));

    const alerta = await screen.findByRole("alert");
    // quem enxerga vê o erro: o foco e a rolagem vão até o alerta, que fica fora da linha da tabela
    await waitFor(() => expect(alerta).toHaveFocus());
    expect(alerta).toHaveAttribute("tabindex", "-1");
    expect(rolar).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
    Element.prototype.scrollIntoView = original;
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
    expect(within(menu).getAllByRole("link").map((l) => l.textContent)).toEqual(["Início", "Fila de leads", "Minhas tarefas"]);
    expect(within(menu).queryByText("Configuração")).not.toBeInTheDocument();
    // entrar direto pela URL também não mostra a tela nem chama a API de configuração
    expect(screen.getByText("Sem permissão para esta área.")).toBeInTheDocument();
    // (o sino de avisos chama /notificacoes; nada de /catalogo)
    expect(requisitar.mock.calls.filter(([r]) => r.caminho.startsWith("/catalogo"))).toEqual([]);
  });

  it("carteira_do_gestor_oferece_so_contas_de_parceiro", async () => {
    const ID_GESTOR = "77777777-7777-4777-8777-777777777777";
    const interna = { id: "88888888-8888-4888-8888-888888888888", tipo: "INTERNA", nome: "Mosaico", nivelPortal: null };
    const parceira = { id: "99999999-9999-4999-8999-999999999999", tipo: "PARCEIRO", nome: "Canella & Santos", nivelPortal: null };
    const gestor = { id: ID_GESTOR, nome: "Gestora Exemplo", email: "gestora@exemplo.test", perfil: "GESTOR_PARCEIRO", estado: "ATIVO", contas: [interna.id] };
    const salvar = vi.fn(() => ({ ...gestor, contas: [parceira.id] }));
    const requisitar = rotasFalsas({
      "GET /usuarios": () => pagina([gestor]),
      "GET /catalogo/contas": () => pagina([interna, parceira]),
      [`PATCH /usuarios/${ID_GESTOR}/contas`]: salvar,
    });
    renderizarApp(clienteFalso(vi.fn().mockResolvedValue(euCeo), requisitar), "/configuracao/usuarios");

    const tabela = await screen.findByRole("table", { name: "Usuários" });
    fireEvent.click(await within(tabela).findByRole("button", { name: "Contas da carteira de Gestora Exemplo" }));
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
});
