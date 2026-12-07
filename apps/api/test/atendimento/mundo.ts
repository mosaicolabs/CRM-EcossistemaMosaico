import { novoId, ok, RelogioFixo, type Id, type Transacao } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import type { Usuario } from "../../src/modules/acesso/index.js";
import {
  AutorizacaoAtendimentoPorAcesso,
  DiretorioUsuariosPorAcesso,
  Distribuicao,
  Entrega,
  Etapas,
  Filas,
  Funis,
  FusoSaoPaulo,
  GerenciarAtendentes,
  GerenciarFilas,
  GerenciarFunis,
  Horario,
  BuscarContatos,
  ConsultaLeads,
  Linha,
  Notas,
  Prazos,
  SemearAtendimento,
  Tarefas,
  novoLead,
  type DependenciasAtendimento,
  type IntervaloSemanal,
  type Jornada,
  type Lead,
  type SituacaoDeAvaliacao,
  type SituacoesDeAvaliacao,
} from "../../src/modules/atendimento/index.js";
import {
  CampanhasEmMemoria,
  ChavesEmMemoria,
  ContasEmMemoria,
  RepositorioAtendimentoEmMemoria,
  RepositorioDistribuicaoEmMemoria,
  RepositorioEntradasEmMemoria,
  RepositorioFunisEmMemoria,
  RepositorioTrabalhoEmMemoria,
  AtribuicoesEmMemoria,
  NomesDoCatalogoEmMemoria,
} from "../../src/modules/atendimento/testes/index.js";
import { CancelarVendaDoLead, RegistrarVenda } from "../../src/modules/vendas/index.js";
import { RepositorioVendasEmMemoria } from "../../src/modules/vendas/testes/index.js";

/**
 * Porta de avaliação do mundo do atendimento sozinho: nenhum lead tem avaliação, então todo lead
 * sai como `SEM_AVALIACAO`. O mundo do `afiliados` troca por uma porta com avaliações reais.
 */
const situacoesSemAvaliacao: SituacoesDeAvaliacao = {
  async situacoesPorLeads(leadIds) {
    return new Map<Id, SituacaoDeAvaliacao>(leadIds.map((id): [Id, SituacaoDeAvaliacao] => [id, "SEM_AVALIACAO"]));
  },
  async leadsPorFiltro() {
    return [];
  },
};
import { criarMundo } from "../acesso/mundo.js";

/** Quinta-feira, 03/12/2026, 09:00 em São Paulo (12:00 UTC). */
export const INICIO = new Date("2026-12-03T12:00:00.000Z");
export const REQUEST_ID = "req-atendimento-1";

/** EXEMPLO FICTÍCIO (D4): expediente 8h–18h de segunda a sexta. Só para testes e seed de dev. */
export const SEG_A_SEX_8_18: IntervaloSemanal[] = [1, 2, 3, 4, 5].map((dia) => ({
  dia: dia as IntervaloSemanal["dia"],
  inicio: 8 * 60,
  fim: 18 * 60,
}));
/** EXEMPLO FICTÍCIO (D4): prazo de primeiro contato de 30 minutos. */
export const PRAZO_30_MIN = 30;

/** Monta o módulo `atendimento` com adaptadores em memória, ligado ao `acesso` em memória. */
export function criarMundoAtendimento() {
  const acesso = criarMundo();
  const relogio = new RelogioFixo(INICIO);
  const outbox = new OutboxEmMemoria();
  const uow = new UnidadeDeTrabalhoEmMemoria(outbox);
  const repo = new RepositorioAtendimentoEmMemoria();
  const contas = new ContasEmMemoria();
  const chaves = new ChavesEmMemoria();
  const campanhas = new CampanhasEmMemoria();
  const funisRepo = new RepositorioFunisEmMemoria();
  const distribuicaoRepo = new RepositorioDistribuicaoEmMemoria();
  const entradasRepo = new RepositorioEntradasEmMemoria();
  const trabalhoRepo = new RepositorioTrabalhoEmMemoria(funisRepo, distribuicaoRepo, entradasRepo);
  const atribuicoes = new AtribuicoesEmMemoria();
  const nomesCatalogo = new NomesDoCatalogoEmMemoria();
  // Vendas do módulo `vendas` em memória: o atendimento as cancela na mesma transação (plano 006, C).
  const vendasRepo = new RepositorioVendasEmMemoria();
  const registrarVenda = new RegistrarVenda({ repo: vendasRepo, auditoria: acesso.auditoria, outbox, relogio });
  const cancelarVenda = new CancelarVendaDoLead({ repo: vendasRepo, auditoria: acesso.auditoria, relogio });
  const deps: DependenciasAtendimento<Usuario> = {
    uow,
    repo,
    auditoria: acesso.auditoria,
    autorizacao: new AutorizacaoAtendimentoPorAcesso(),
    usuarios: new DiretorioUsuariosPorAcesso(acesso.usuarios),
    contas,
    chaves,
    campanhas,
    funis: funisRepo,
    distribuicao: distribuicaoRepo,
    entradas: entradasRepo,
    trabalho: trabalhoRepo,
    outbox,
    fuso: new FusoSaoPaulo(),
    relogio,
    vendas: {
      cancelarDoLead: async (tx, leadId, motivo, atorId, requestId) => {
        await cancelarVenda.executar(tx, { leadId, motivo, atorId, requestId });
      },
    },
  };
  const gerenciarFilas = new GerenciarFilas(deps);
  const filas = new Filas(deps);
  const funis = new Funis(deps);
  const semear = new SemearAtendimento(deps);

  /** Cria uma conta no "catálogo" de teste e devolve o id. */
  function novaConta(): Id {
    const id = novoId();
    contas.adicionar(id);
    return id;
  }

  /**
   * Fila ATIVA (EXEMPLO FICTÍCIO: 8h–18h seg–sex, 30 min) da jornada pedida, com uma conta nova
   * e os membros informados.
   */
  async function filaPronta(
    ceo: Usuario,
    opcoes: { jornada?: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO"; membros?: Usuario[]; contas?: Id[] } = {},
  ) {
    const contasDaFila = opcoes.contas ?? [novaConta()];
    const f = await gerenciarFilas.criar(ceo, {
      nome: `Fila ${novoId().slice(0, 8)}`,
      jornada: opcoes.jornada ?? "EMPRESA",
      contas: contasDaFila,
      requestId: REQUEST_ID,
    });
    if (!f.ok) throw new Error(f.erro.mensagem);
    const id = f.valor.id;
    for (const r of [
      await gerenciarFilas.definirHorario(ceo, { filaId: id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID }),
      await gerenciarFilas.definirPrazo(ceo, { filaId: id, minutos: PRAZO_30_MIN, requestId: REQUEST_ID }),
      await gerenciarFilas.ativar(ceo, { filaId: id, requestId: REQUEST_ID }),
    ]) {
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    for (const m of opcoes.membros ?? []) {
      // Um segundo entre as entradas: a ordem da carteira (a do rodízio) fica a da lista.
      relogio.avancar(1000);
      const r = await gerenciarFilas.adicionarMembro(ceo, { filaId: id, usuarioId: m.id, requestId: REQUEST_ID });
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    return { filaId: id, contas: contasDaFila };
  }

  /** Grava algo direto no repositório, numa transação de teste. */
  async function gravar(fn: (tx: Transacao) => Promise<void>) {
    return uow.executar(async (tx) => {
      await fn(tx);
      return ok(null);
    });
  }

  /** Cria uma campanha no "catálogo" de teste, da conta informada, e devolve o id. */
  function novaCampanha(contaId: Id): Id {
    const id = novoId();
    campanhas.adicionar(id, contaId);
    return id;
  }

  /**
   * Lead de teste (esqueleto, sem dado pessoal) na etapa de entrada do funil escolhido por
   * `Funis.funilDe`. Semeia o funil padrão se ainda não existe. Não há endpoint que crie leads.
   */
  async function novoLeadDeTeste(
    opcoes: { jornada?: Jornada; contaId?: Id; campanhaId?: Id | null; responsavelId?: Id | null } = {},
  ): Promise<Lead> {
    if (!(await funisRepo.buscarFunilPadrao())) {
      const r = await semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    const contaId = opcoes.contaId ?? novaConta();
    const funil = await funis.funilDe({ contaId, campanhaId: opcoes.campanhaId ?? null });
    if (!funil.ok) throw new Error(funil.erro.mensagem);
    const lead = novoLead(
      {
        jornada: opcoes.jornada ?? "EMPRESA",
        contaId,
        ofertaId: novoId(),
        campanhaId: opcoes.campanhaId ?? null,
        responsavelId: opcoes.responsavelId ?? null,
      },
      funil.valor,
      relogio,
    );
    if (!lead.ok) throw new Error(lead.erro.mensagem);
    await gravar((tx) => funisRepo.salvarLead(tx, lead.valor));
    return lead.valor;
  }

  return {
    acesso,
    outbox,
    campanhas,
    funisRepo,
    funis,
    gerenciarFunis: new GerenciarFunis(deps),
    etapas: new Etapas(deps),
    entrega: new Entrega(deps),
    registrarVenda,
    vendasRepo,
    distribuicaoRepo,
    entradasRepo,
    trabalhoRepo,
    atribuicoes,
    tarefas: new Tarefas(deps),
    linha: new Linha(deps),
    leads: new ConsultaLeads(deps, atribuicoes, nomesCatalogo),
    contatos: new BuscarContatos(deps, atribuicoes, nomesCatalogo, situacoesSemAvaliacao),
    situacoes: situacoesSemAvaliacao,
    nomesCatalogo,
    notas: new Notas(deps),
    distribuicao: new Distribuicao(deps),
    prazos: new Prazos(deps),
    novaCampanha,
    novoLeadDeTeste,
    relogio,
    uow,
    repo,
    contas,
    chaves,
    deps,
    gerenciarFilas,
    atendentes: new GerenciarAtendentes(deps),
    filas,
    horario: new Horario(deps),
    semear,
    novaConta,
    filaPronta,
    gravar,
  };
}

/** Tipo do mundo de teste do atendimento (para outros mundos de teste que o reaproveitam). */
export type MundoAtendimento = ReturnType<typeof criarMundoAtendimento>;
