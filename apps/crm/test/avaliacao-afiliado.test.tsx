/**
 * Bloco Avaliação na ficha do lead AFILIADO e a folha de decisão (plano 005, Tarefa E). Só quem tem
 * `afiliados.avaliar` vê o bloco. A sugestão de frente nunca vem marcada; recusar e aprovar exigem o
 * que a regra pede; a confirmação da liberação só aparece para quem tem `afiliados.liberar`. Toasts
 * só com texto do catálogo. EXEMPLO FICTÍCIO: nomes, contas e textos de teste, sem dado real.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RespostaEu } from "@mosaico-crm/contracts";
import { ErroApi, type Requisicao } from "../src/api/cliente";
import { clienteFalso, euAtendente, euCeo, renderizarApp, rotasFalsas } from "./ajudas";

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

const ID_LEAD = "a1111111-1111-4111-8111-111111111111";
const ID_AVALIACAO = "a3333333-3333-4333-8333-333333333333";
const ID_CRITERIO = "a4444444-4444-4444-8444-444444444444";
const ID_CRITERIO_DESATIVADO = "a7777777-7777-4777-8777-777777777777";
const ID_CONTA_FREE = "a5555555-5555-4555-8555-555555555555";
const ID_CONTA_RADIO = "a6666666-6666-4666-8666-666666666666";
const ID_FUNIL = "a8888888-8888-4888-8888-888888888888";
const ID_ETAPA = "a9999999-9999-4999-8999-999999999999";
const AGORA = "2026-12-04T12:00:00.000Z";

/** Gestor de afiliados: vê e decide, mas não libera (só o CEO libera). EXEMPLO FICTÍCIO. */
const gestorAfiliados: RespostaEu = {
  id: "b1111111-1111-4111-8111-111111111111",
  nome: "Gestora Exemplo Ficticio",
  perfil: "GESTOR_AFILIADOS",
  capacidades: ["leads.ver", "afiliados.avaliar"],
};
const ceoQueLibera: RespostaEu = { ...euCeo, capacidades: [...euCeo.capacidades, "afiliados.liberar"] };

const lead = {
  id: ID_LEAD,
  jornada: "AFILIADO",
  contaId: ID_CONTA_FREE,
  ofertaId: ID_CONTA_FREE,
  campanhaId: null,
  nichoId: null,
  funilId: ID_FUNIL,
  etapaId: ID_ETAPA,
  categoriaBase: "EM_ANDAMENTO",
  estado: "ABERTO",
  responsavelId: null,
  filaId: null,
  naReserva: false,
  nome: "Pessoa Exemplo Ficticio",
  morno: true,
  criadoEm: AGORA,
  tarefa: null,
};

/** Ficha AFILIADO: a frente é "free" e o interesse ("Quero indicar") é "radio". */
const ficha = {
  lead,
  motivoPerda: null,
  contato: { telefone: "5521900000000", email: null },
  detalhes: {
    jornada: "AFILIADO",
    nome: "Pessoa Exemplo Ficticio",
    cidade: "Cidade Exemplo",
    uf: "RJ",
    vendas: "atual",
    segmentos: ["comercio"],
    frente: "free",
    pagamento: "mei",
    comoConheceu: "instagram",
    indicacao: null,
    interesse: { produto: "radio", origem: "pagina-exemplo", em: AGORA },
  },
  atribuicoes: [],
  tarefaAberta: null,
  possivelMesmoContato: { visiveis: [], haOutrosRelacionados: false },
  entregueEm: null,
  controleEtapa: "MOSAICO",
};

const funil = {
  id: ID_FUNIL,
  nome: "Funil padrão",
  etapas: [{ id: ID_ETAPA, funilId: ID_FUNIL, nome: "Em conversa", categoriaBase: "EM_ANDAMENTO", ordem: 0, exemploFicticio: true }],
};

const criterio = { id: ID_CRITERIO, nome: "Critério de teste EXEMPLO FICTÍCIO", descricao: null, ativo: true, ordem: 0 };
const contas = {
  itens: [
    { id: ID_CONTA_RADIO, nome: "Rádio de teste EXEMPLO FICTÍCIO", codigoFrente: "radio" },
    { id: ID_CONTA_FREE, nome: "Free de teste EXEMPLO FICTÍCIO", codigoFrente: "free" },
  ],
};

const regraAtiva = {
  id: "c1111111-1111-4111-8111-111111111111",
  versao: 2,
  ativa: true,
  pesos: { vendas: { atual: 30 }, segmentos: {}, pagamento: { mei: 10 }, comoConheceu: {} },
  bonusMorno: 5,
  criadaEm: AGORA,
  criadaPor: gestorAfiliados.id,
};

/** Avaliação no formato de `RespostaAvaliacao`; `extra` sobrescreve os campos. */
function avaliacao(extra: Record<string, unknown> = {}) {
  return {
    id: ID_AVALIACAO,
    leadId: ID_LEAD,
    estado: "EM_AVALIACAO",
    criadoEm: AGORA,
    atualizadoEm: AGORA,
    marcacoes: [],
    historico: [{ de: null, para: "EM_AVALIACAO", atorId: gestorAfiliados.id, ocorridoEm: AGORA }],
    notas: [],
    entrevistas: [],
    decisoes: [],
    liberacao: null,
    ...extra,
  };
}

/** Servidor falso do lead e da avaliação. Todas as chamadas entram em `chamadas`. */
function servidor(
  chamadas: Requisicao[],
  opcoes: {
    avaliacao?: unknown;
    regra?: unknown;
    jornada?: "AFILIADO" | "EMPRESA";
    rotas?: Record<string, (r: Requisicao) => unknown>;
  } = {},
) {
  const base = rotasFalsas({
    [`GET /atendimento/leads/${ID_LEAD}`]: () =>
      opcoes.jornada === "EMPRESA"
        ? { ...ficha, lead: { ...lead, jornada: "EMPRESA" }, detalhes: { jornada: "EMPRESA", nome: "Pessoa Exemplo Ficticio", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" } }
        : ficha,
    [`GET /atendimento/leads/${ID_LEAD}/funil`]: () => funil,
    [`GET /atendimento/leads/${ID_LEAD}/linha-do-tempo`]: () => ({ itens: [] }),
    [`GET /afiliados/avaliacoes/${ID_LEAD}`]: () => opcoes.avaliacao ?? null,
    "GET /afiliados/criterios": () => ({ itens: [criterio] }),
    "GET /afiliados/regras-nota/ativa": () => opcoes.regra ?? null,
    "GET /afiliados/contas-parceiro": () => contas,
    ...(opcoes.rotas ?? {}),
  });
  return async (r: Requisicao) => {
    chamadas.push(r);
    return base(r);
  };
}

function abrirFicha(eu: RespostaEu, requisitar: ReturnType<typeof servidor>, rota = `/leads/${ID_LEAD}`) {
  return renderizarApp(clienteFalso(async () => eu, requisitar), rota);
}

const postsDe = (chamadas: Requisicao[], fim: string) => chamadas.filter((c) => c.metodo === "POST" && c.caminho.endsWith(fim));

describe("bloco Avaliação na ficha do afiliado (Tarefa E)", () => {
  it("bloco_avaliacao_so_para_afiliado_e_quem_avalia", async () => {
    // Lead AFILIADO com quem avalia: o bloco aparece.
    const chamadasGestor: Requisicao[] = [];
    const { unmount } = abrirFicha(gestorAfiliados, servidor(chamadasGestor, { avaliacao: null }));
    expect(await screen.findByRole("heading", { name: "Avaliação" })).toBeInTheDocument();
    expect(chamadasGestor.some((c) => c.caminho === `/afiliados/avaliacoes/${ID_LEAD}`)).toBe(true);
    unmount();

    // Atendente (sem `afiliados.avaliar`): nem o bloco nem a leitura da avaliação.
    const chamadasAtendente: Requisicao[] = [];
    const segundo = abrirFicha(euAtendente, servidor(chamadasAtendente, { avaliacao: null }));
    expect(await screen.findByRole("heading", { name: "Lead: Pessoa Exemplo Ficticio" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Avaliação" })).not.toBeInTheDocument();
    expect(chamadasAtendente.some((c) => c.caminho.startsWith("/afiliados/"))).toBe(false);
    segundo.unmount();

    // Lead de EMPRESA, mesmo com `afiliados.avaliar`: o bloco não existe na jornada de serviços.
    const chamadasEmpresa: Requisicao[] = [];
    abrirFicha(euCeo, servidor(chamadasEmpresa, { avaliacao: null, jornada: "EMPRESA" }));
    expect(await screen.findByRole("heading", { name: "Lead: Pessoa Exemplo Ficticio" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Avaliação" })).not.toBeInTheDocument();
    expect(chamadasEmpresa.some((c) => c.caminho.startsWith("/afiliados/avaliacoes"))).toBe(false);
  });

  it("nota_mostra_parcelas_e_versao", async () => {
    const nota = {
      id: "d1111111-1111-4111-8111-111111111111",
      regraVersao: 2,
      total: 40,
      parcelas: [
        { campo: "vendas", valor: "atual", pontos: 30 },
        { campo: "segmentos", valor: "comercio", pontos: 0 },
        { campo: "pagamento", valor: "mei", pontos: 10 },
        { campo: "comoConheceu", valor: "instagram", pontos: 0 },
        { campo: "interesse", valor: "morno", pontos: 0 },
      ],
      calculadaEm: AGORA,
      atorId: gestorAfiliados.id,
    };
    abrirFicha(gestorAfiliados, servidor([], { avaliacao: avaliacao({ notas: [nota] }), regra: regraAtiva }));

    const tabela = await screen.findByRole("table", { name: "Nota da avaliação" });
    expect(within(tabela).getByText("Experiência com vendas")).toBeInTheDocument();
    expect(within(tabela).getByText("Sim, trabalha com vendas hoje")).toBeInTheDocument();
    expect(within(tabela).getByText("30")).toBeInTheDocument();
    expect(within(tabela).getByText("Total")).toBeInTheDocument();
    expect(within(tabela).getByText("40")).toBeInTheDocument();
    expect(screen.getByText("Versão 2 da regra")).toBeInTheDocument();
  });

  it("sem_regra_mostra_pendente", async () => {
    abrirFicha(gestorAfiliados, servidor([], { avaliacao: avaliacao(), regra: null }));
    expect(await screen.findByText("Nota: [PENDENTE] — regra não configurada")).toBeInTheDocument();
  });

  it("aprovar_exige_ao_menos_uma_conta", async () => {
    const chamadas: Requisicao[] = [];
    abrirFicha(gestorAfiliados, servidor(chamadas, { avaliacao: avaliacao(), regra: regraAtiva }));
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Aprovar" }));
    fireEvent.click(within(folha).getByRole("button", { name: "Confirmar decisão" }));

    expect(await within(folha).findByRole("alert")).toHaveTextContent("Escolha ao menos uma empresa");
    expect(postsDe(chamadas, "/decisao")).toHaveLength(0);
  });

  it("sugestao_de_frente_nao_vem_marcada", async () => {
    abrirFicha(gestorAfiliados, servidor([], { avaliacao: avaliacao(), regra: regraAtiva }));
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Aprovar" }));

    const free = await within(folha).findByRole("checkbox", { name: /Free de teste/ });
    const radio = within(folha).getByRole("checkbox", { name: /Rádio de teste/ });
    // A frente do lead (free) e o "Quero indicar" (radio) aparecem destacados, mas nada vem marcado.
    expect(within(folha).getByText("Frente do lead")).toBeInTheDocument();
    expect(within(folha).getByText("Quero indicar")).toBeInTheDocument();
    expect(free).not.toBeChecked();
    expect(radio).not.toBeChecked();
  });

  it("aprovar_envia_so_as_contas_marcadas", async () => {
    const chamadas: Requisicao[] = [];
    abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao(),
        regra: regraAtiva,
        rotas: {
          [`POST /afiliados/avaliacoes/${ID_LEAD}/decisao`]: () => avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO" }),
        },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Aprovar" }));
    fireEvent.click(await within(folha).findByRole("checkbox", { name: /Free de teste/ }));
    fireEvent.click(within(folha).getByRole("button", { name: "Confirmar decisão" }));

    await waitFor(() => expect(postsDe(chamadas, "/decisao")).toHaveLength(1));
    expect(postsDe(chamadas, "/decisao")[0]!.corpo).toEqual({ decisao: "APROVAR", frentes: [ID_CONTA_FREE], motivo: null });
  });

  it("recusar_exige_motivo_com_foco_no_campo", async () => {
    const chamadas: Requisicao[] = [];
    abrirFicha(gestorAfiliados, servidor(chamadas, { avaliacao: avaliacao(), regra: regraAtiva }));
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Recusar" }));
    fireEvent.click(within(folha).getByRole("button", { name: "Confirmar decisão" }));

    expect(await within(folha).findByRole("alert")).toHaveTextContent("Informe o motivo da recusa");
    expect(screen.getByLabelText("Motivo da recusa")).toHaveFocus();
    expect(postsDe(chamadas, "/decisao")).toHaveLength(0);
  });

  it("clique_duplo_na_decisao_gera_uma_requisicao", async () => {
    const chamadas: Requisicao[] = [];
    abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao(),
        regra: regraAtiva,
        rotas: { [`POST /afiliados/avaliacoes/${ID_LEAD}/decisao`]: () => avaliacao({ estado: "RECUSADO" }) },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Recusar" }));
    fireEvent.change(within(folha).getByLabelText("Motivo da recusa"), { target: { value: "Motivo de teste EXEMPLO FICTÍCIO" } });
    const botao = within(folha).getByRole("button", { name: "Confirmar decisão" });
    fireEvent.click(botao);
    fireEvent.click(botao);

    await waitFor(() => expect(postsDe(chamadas, "/decisao")).toHaveLength(1));
  });

  it("confirmar_liberacao_so_para_admin", async () => {
    const aprovada = avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO" });
    abrirFicha(gestorAfiliados, servidor([], { avaliacao: aprovada, regra: regraAtiva }));
    expect(await screen.findByText(/Aguardando liberação pelo CEO/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar liberação" })).not.toBeInTheDocument();
  });

  it("confirmar_liberacao_abre_dialogo_e_so_o_admin_ve_o_botao", async () => {
    const chamadas: Requisicao[] = [];
    abrirFicha(
      ceoQueLibera,
      servidor(chamadas, {
        avaliacao: avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO" }),
        regra: regraAtiva,
        rotas: { [`POST /afiliados/avaliacoes/${ID_LEAD}/liberacao`]: () => avaliacao({ estado: "LIBERADO", liberacao: { confirmadaPor: ceoQueLibera.id, confirmadaEm: AGORA, observacao: null } }) },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar liberação" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(within(dialogo).getByText(/já existir no Sistema Comercial Mosaico/)).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar liberação" }));
    await waitFor(() => expect(postsDe(chamadas, "/liberacao")).toHaveLength(1));
  });

  it("erro_ao_carregar_contas_nao_diz_que_nao_ha_contas", async () => {
    abrirFicha(
      gestorAfiliados,
      servidor([], {
        avaliacao: avaliacao(),
        regra: regraAtiva,
        rotas: {
          "GET /afiliados/contas-parceiro": () => {
            throw new ErroApi({ status: 500, codigo: "ERRO_INTERNO", mensagem: "", requestId: undefined });
          },
        },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Decidir avaliação" }));
    const folha = await screen.findByRole("dialog", { name: "Decidir avaliação" });
    fireEvent.click(within(folha).getByRole("radio", { name: "Aprovar" }));

    expect(await within(folha).findByRole("alert")).toBeInTheDocument();
    expect(within(folha).queryByText("Nenhuma conta de parceiro cadastrada.")).not.toBeInTheDocument();
  });

  it("dialogo_de_liberacao_nao_fecha_durante_o_envio", async () => {
    let concluir: () => void = () => {};
    const enviado = new Promise<void>((resolver) => {
      concluir = resolver;
    });
    const chamadas: Requisicao[] = [];
    abrirFicha(
      ceoQueLibera,
      servidor(chamadas, {
        avaliacao: avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO" }),
        regra: regraAtiva,
        rotas: {
          [`POST /afiliados/avaliacoes/${ID_LEAD}/liberacao`]: async () => {
            await enviado;
            return avaliacao({ estado: "LIBERADO", liberacao: { confirmadaPor: ceoQueLibera.id, confirmadaEm: AGORA, observacao: null } });
          },
        },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar liberação" }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar liberação" }));
    await waitFor(() => expect(postsDe(chamadas, "/liberacao")).toHaveLength(1));

    // Com a requisição em curso, Esc não fecha o diálogo.
    fireEvent.keyDown(dialogo, { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    concluir();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("bloco_nao_lista_criterio_desativado", async () => {
    // EXEMPLO FICTÍCIO: um critério ligado e um desligado que já tem marcação registrada.
    const ligado = { id: ID_CRITERIO, nome: "Critério ligado EXEMPLO FICTÍCIO", descricao: null, ativo: true, ordem: 0 };
    const desligado = { id: ID_CRITERIO_DESATIVADO, nome: "Critério desligado EXEMPLO FICTÍCIO", descricao: null, ativo: false, ordem: 10 };
    const chamadas: Requisicao[] = [];
    abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao({
          marcacoes: [
            { criterioId: ID_CRITERIO_DESATIVADO, criterioNome: desligado.nome, criterioAtivo: false, valor: "ATENDE", observacao: null, atualizadoEm: AGORA },
          ],
        }),
        regra: regraAtiva,
        rotas: {
          // Como a API (`stringbool`, padrão false): só com "true" na consulta voltam os desligados.
          "GET /afiliados/criterios": (r) => ({ itens: [ligado, desligado].filter((c) => c.ativo || String(r.consulta?.incluirInativos) === "true") }),
        },
      }),
    );

    const tabela = await screen.findByRole("table", { name: "Checklist da avaliação" });
    // O ligado aparece com resposta editável; o desligado não vira linha nem rádio.
    expect(within(tabela).getByRole("radiogroup", { name: "Resposta: Critério ligado EXEMPLO FICTÍCIO" })).toBeInTheDocument();
    expect(within(tabela).queryByText("Critério desligado EXEMPLO FICTÍCIO")).not.toBeInTheDocument();
    expect(within(tabela).queryAllByRole("radiogroup")).toHaveLength(1);
    // A marcação antiga do desligado continua só como histórico.
    expect(screen.getByText(/Critérios desativados com marcação registrada ficam no histórico/)).toHaveTextContent("Critério desligado EXEMPLO FICTÍCIO");
    // O bloco pede só os critérios ligados (a tela de Configuração continua pedindo todos).
    const consulta = chamadas.find((c) => c.caminho === "/afiliados/criterios");
    expect(consulta?.consulta).toEqual({ incluirInativos: "false" });
  });

  it("decisao_sugere_mover_etapa_sem_mover", async () => {
    const decisao = (tipo: "APROVAR" | "RECUSAR", contaIds: string[], motivo: string | null) => ({
      id: "e1111111-1111-4111-8111-111111111111",
      tipo,
      motivo,
      contaIds,
      atorId: gestorAfiliados.id,
      decididaEm: AGORA,
    });
    const chamadas: Requisicao[] = [];
    const sugestao = /A decisão não muda a etapa do funil\. Para refletir no funil, mova o lead para uma etapa Ganho/;

    // Aprovado: a sugestão aponta para Ganho.
    const aprovado = abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO", decisoes: [decisao("APROVAR", [ID_CONTA_FREE], null)] }),
        regra: regraAtiva,
      }),
    );
    expect(await screen.findByText(sugestao)).toHaveTextContent("uma etapa Ganho (aprovado) ou Perdido (recusado) em Mover etapa");
    aprovado.unmount();

    // Recusado: a mesma orientação, agora para Perdido.
    const recusado = abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao({ estado: "RECUSADO", decisoes: [decisao("RECUSAR", [], "Motivo de teste EXEMPLO FICTÍCIO")] }),
        regra: regraAtiva,
      }),
    );
    expect(await screen.findByText(sugestao)).toBeInTheDocument();
    recusado.unmount();

    // Liberado: a orientação continua valendo (a etapa ainda não foi movida).
    const liberado = abrirFicha(
      gestorAfiliados,
      servidor(chamadas, {
        avaliacao: avaliacao({ estado: "LIBERADO", decisoes: [decisao("APROVAR", [ID_CONTA_FREE], null)], liberacao: { confirmadaPor: ceoQueLibera.id, confirmadaEm: AGORA } }),
        regra: regraAtiva,
      }),
    );
    expect(await screen.findByText(sugestao)).toBeInTheDocument();
    liberado.unmount();

    // Sugerir não é mover: nenhuma escrita sai da tela (o movimento é pelo fluxo de etapa já existente).
    expect(chamadas.filter((c) => c.metodo !== "GET")).toHaveLength(0);
  });

  it("entrevista_mostra_quem_entrevistou", async () => {
    const entrevista = {
      id: "f1111111-1111-4111-8111-111111111111",
      realizadaEm: AGORA,
      entrevistadorId: gestorAfiliados.id,
      anotacoes: "Anotação de teste EXEMPLO FICTÍCIO",
      registradaEm: AGORA,
    };
    abrirFicha(gestorAfiliados, servidor([], { avaliacao: avaliacao({ entrevistas: [entrevista] }), regra: regraAtiva }));

    // Entrevistador é o próprio usuário: a regra única de nome mostra "Você".
    expect(await screen.findByText(/^Entrevista em .+, por Você$/)).toBeInTheDocument();
  });

  it("liberacao_mostra_quem_liberou", async () => {
    abrirFicha(
      ceoQueLibera,
      servidor([], {
        avaliacao: avaliacao({ estado: "LIBERADO", decisoes: [{ id: "e1111111-1111-4111-8111-111111111111", tipo: "APROVAR", motivo: null, contaIds: [ID_CONTA_FREE], atorId: gestorAfiliados.id, decididaEm: AGORA }], liberacao: { confirmadaPor: ceoQueLibera.id, confirmadaEm: AGORA } }),
        regra: regraAtiva,
      }),
    );

    expect(await screen.findByText(/^Liberado em .+ por Você\.$/)).toBeInTheDocument();
  });

  it("toast_nao_contem_dado_pessoal", async () => {
    const observacao = "Observação pessoal de teste EXEMPLO FICTÍCIO 99999";
    abrirFicha(
      ceoQueLibera,
      servidor([], {
        avaliacao: avaliacao({ estado: "APROVADO_AGUARDANDO_LIBERACAO" }),
        regra: regraAtiva,
        rotas: {
          [`POST /afiliados/avaliacoes/${ID_LEAD}/liberacao`]: () => {
            throw new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: observacao, requestId: "req-teste-1", motivo: "LIBERACAO_JA_CONFIRMADA" });
          },
        },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar liberação" }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialogo).getByLabelText(/Observação/), { target: { value: observacao } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar liberação" }));

    expect(await screen.findByText("A liberação já foi confirmada")).toBeInTheDocument();
    // Só os toasts: o texto da observação (dado pessoal) não vai a nenhum deles, nem o requestId.
    const toasts = Array.from(document.querySelectorAll("[data-sonner-toast]"))
      .map((t) => t.textContent ?? "")
      .join(" ");
    expect(toasts).toContain("A liberação já foi confirmada");
    expect(toasts).not.toContain(observacao);
    expect(toasts).not.toContain("req-teste-1");
  });
});
