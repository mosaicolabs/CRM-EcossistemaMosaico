import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { ContatoDoLead, DetalhesDoLead } from "../dominio/entrada.js";
import type { CategoriaBase } from "../dominio/funil.js";
import type { EstadoLead } from "../dominio/lead.js";
import type { Tarefa, TipoTarefa } from "../dominio/tarefa.js";
import type { MovimentoLead, NotaLead } from "../dominio/trabalho.js";
import type { Jornada } from "../dominio/tipos.js";
import type { Visibilidade } from "../dominio/visibilidade.js";
import type { Pagina, Paginacao } from "./portas.js";

/** Filtros da fila de leads (T1.7). Todos opcionais e combinados com E. */
export interface FiltroLeads {
  jornada?: Jornada;
  contaId?: Id;
  campanhaId?: Id;
  nichoId?: Id;
  etapaId?: Id;
  responsavelId?: Id;
  /** `true`: a tarefa aberta venceu; `false`: não há tarefa aberta vencida. */
  prazoEstourado?: boolean;
  /** `true`: lead AFILIADO com o sinal "morno" (interesse); `false`: sem o sinal. */
  morno?: boolean;
  naReserva?: boolean;
}

/** Resumo do lead para a fila e para o topo da ficha. `nome` é dado pessoal (só na resposta). */
export interface LeadResumo {
  id: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  funilId: Id;
  etapaId: Id;
  categoriaBase: CategoriaBase;
  estado: EstadoLead;
  responsavelId: Id | null;
  filaId: Id | null;
  naReserva: boolean;
  nome: string | null;
  morno: boolean;
  criadoEm: Date;
  tarefa: TarefaResumo | null;
}

export interface TarefaResumo {
  id: Id;
  tipo: TipoTarefa;
  descricao: string;
  vencimento: Date;
  /** Venceu até o instante da consulta. */
  prazoEstourado: boolean;
}

/** Item de "minhas tarefas de hoje": a tarefa aberta e o lead dela. */
export interface TarefaDoDia {
  tarefa: TarefaResumo;
  lead: { id: Id; jornada: Jornada; contaId: Id; etapaId: Id; nome: string | null };
}

/** Filtros da busca de contatos (plano 004, Tarefa G). `busca` já aparada, com 2 a 80 caracteres. */
export interface FiltroContatos {
  jornada: Jornada;
  busca?: string;
  contaId?: Id;
  frente?: string;
  /** Com `frente`, inclui o sinal "Quero indicar" (interesse) da mesma frente. Padrão: não. */
  incluirQueroIndicar?: boolean;
  etapaCategoria?: CategoriaBase;
  responsavelId?: Id;
  /** Restrição de ids resolvida pelo caso de uso a partir da avaliação (porta `SituacoesDeAvaliacao`). */
  leadIds?: readonly Id[];
  /** Ids a tirar da busca, também resolvidos pela porta (ex.: "sem avaliação" = fora dos que têm). */
  excluirLeadIds?: readonly Id[];
}

/** Linha da busca de contatos vinda do banco. Nomes de catálogo e de usuário são lidos pelo caso de uso. */
export interface LinhaDeContato {
  leadId: Id;
  contaId: Id;
  ofertaId: Id;
  etapaNome: string;
  categoriaBase: CategoriaBase;
  responsavelId: Id | null;
  nome: string | null;
  cidade: string | null;
  uf: string | null;
  empresa: string | null;
  /** Último movimento, nota ou a própria criação do lead (o mais recente). */
  ultimaAtividadeEm: Date;
}

/** Dados da jornada e contato do lead (dados pessoais: nunca em log, evento ou URL). */
export interface DadosDoLead {
  contato: ContatoDoLead | null;
  detalhes: DetalhesDoLead | null;
}

/**
 * Trabalho no lead (T1.6), schema `atendimento`. Toda listagem filtra pela `Visibilidade` no
 * próprio banco (nada de buscar tudo e filtrar na memória) e é paginada.
 */
/** Ids distintos (conta, campanha, nicho, funil) dos leads dentro de uma visibilidade. */
export interface IdsDosLeadsVisiveis {
  contaIds: Id[];
  campanhaIds: Id[];
  nichoIds: Id[];
  funilIds: Id[];
}

export interface RepositorioTrabalho {
  /** Ids distintos dos leads que a visibilidade alcança (filtro no banco, sem dado pessoal). */
  idsDosLeadsVisiveis(visibilidade: Visibilidade, tx?: Transacao): Promise<IdsDosLeadsVisiveis>;
  registrarMovimento(tx: Transacao, m: MovimentoLead): Promise<void>;
  movimentosDoLead(leadId: Id, tx?: Transacao): Promise<MovimentoLead[]>;
  salvarNota(tx: Transacao, nota: NotaLead): Promise<void>;
  notasDoLead(leadId: Id, tx?: Transacao): Promise<NotaLead[]>;
  /** Todas as tarefas do lead (abertas e encerradas), mais antigas primeiro. */
  tarefasDoLead(leadId: Id, tx?: Transacao): Promise<Tarefa[]>;
  /** Fila de leads com os filtros da T1.7, só dentro da visibilidade, mais novos primeiro. */
  listarLeads(
    filtro: FiltroLeads,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
    tx?: Transacao,
  ): Promise<Pagina<LeadResumo>>;
  /**
   * Busca de contatos de UMA jornada, só dentro da visibilidade, filtrada no banco (nome, e-mail ou
   * telefone; nunca na memória). Mais novos primeiro. Não devolve telefone nem e-mail.
   */
  buscarContatos(filtro: FiltroContatos, visibilidade: Visibilidade, paginacao: Paginacao, tx?: Transacao): Promise<Pagina<LinhaDeContato>>;
  /** Resumo de um lead (sem filtro de visibilidade: quem chama confere antes). */
  resumoDoLead(leadId: Id, instante: Date, tx?: Transacao): Promise<LeadResumo | null>;
  dadosDoLead(leadId: Id, tx?: Transacao): Promise<DadosDoLead>;
  /**
   * Tarefas ABERTAS de leads de que o usuário é responsável, com vencimento antes de `ate`
   * (inclui as vencidas), dentro da visibilidade, por vencimento.
   */
  tarefasAbertasDoResponsavel(
    usuarioId: Id,
    ate: Date,
    visibilidade: Visibilidade,
    paginacao: Paginacao,
    instante: Date,
    tx?: Transacao,
  ): Promise<Pagina<TarefaDoDia>>;
}

/** Atribuição de mídia de uma entrada do lead (lida da `captacao`, pela interface pública dela). */
export interface AtribuicaoDoLead {
  reciboId: Id;
  recebidoEm: Date;
  origem: string | null;
  utm: { source: string | null; medium: string | null; campaign: string | null; content: string | null; term: string | null };
  fbclid: string | null;
  gclid: string | null;
  landingId: Id | null;
}

/** Porta de leitura das atribuições (ligada na raiz de composição ao leitor da `captacao`). */
export interface AtribuicoesDoLead {
  doLead(leadId: Id): Promise<AtribuicaoDoLead[]>;
  /** Atribuições de vários leads numa consulta só (`IN`); leads sem atribuição não entram no mapa. */
  doLeads(leadIds: readonly Id[]): Promise<Map<Id, AtribuicaoDoLead[]>>;
}
