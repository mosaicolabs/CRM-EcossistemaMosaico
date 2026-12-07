import { z } from "zod";
import { CODIGOS_FRENTE_API, JORNADAS_API, NIVEIS_PORTAL_API, TIPOS_CONTA_API } from "./catalogo.js";

/**
 * Contratos do painel inicial (T1.9), em `/api/crm/v1/painel`: funil e equipe. Só agregados (nunca
 * contato nem nome de lead). Toda métrica sai rotulada pela jornada: não existe total que some
 * AFILIADO, EMPRESA e COMPRADOR_PARCEIRO. Na URL só entram datas, ids e valores fixos.
 */

const id = z.uuid();
const jornada = z.enum(JORNADAS_API);
/** Data de calendário local (America/Sao_Paulo), `AAAA-MM-DD`. */
const dataLocal = z.iso.date();

/** Maior período aceito, em dias (um ano). */
export const LIMITE_DIAS_PERIODO_API = 366;

export const AGRUPAMENTOS_FUNIL_API = ["jornada", "conta", "campanha", "nicho"] as const;
export const ESCOPOS_PAINEL_API = ["TUDO", "JORNADA", "CONTAS"] as const;

const filtrosPainel = {
  inicio: dataLocal,
  fim: dataLocal,
  jornada: jornada.optional(),
  contaId: id.optional(),
  campanhaId: id.optional(),
  nichoId: id.optional(),
};

/** `GET /painel/funil`. Período fechado [inicio, fim] em datas locais. */
export const consultaPainelFunil = z.strictObject({
  ...filtrosPainel,
  agrupamento: z.enum(AGRUPAMENTOS_FUNIL_API).default("jornada"),
});

/** `GET /painel/equipe`. */
export const consultaPainelEquipe = z.strictObject({ ...filtrosPainel });

// ---------------------------------------------------------------------------------------------
// Respostas

const periodo = z.object({ inicio: dataLocal, fim: dataLocal });
const contagem = z.number().int().min(0);

export const respostaNumerosFunil = z.object({
  entradas: contagem,
  novos: contagem,
  emAndamento: contagem,
  ganhos: contagem,
  perdidos: contagem,
  /** Ganhos ÷ entradas (0 a 1). `null` sem entradas. */
  conversao: z.number().min(0).max(1).nullable(),
});

export const respostaLinhaFunil = z.object({
  jornada,
  /** Conta, campanha ou nicho do agrupamento; `null` no agrupamento por jornada ou sem valor. */
  chave: z.object({ id: z.string().nullable(), nome: z.string().nullable() }).nullable(),
  atual: respostaNumerosFunil,
  anterior: respostaNumerosFunil,
});

export const respostaPainelFunil = z.object({
  escopo: z.enum(ESCOPOS_PAINEL_API),
  periodo,
  anterior: periodo,
  agrupamento: z.enum(AGRUPAMENTOS_FUNIL_API),
  linhas: z.array(respostaLinhaFunil),
});

export const respostaTempoPrimeiroContato = z.object({
  /** Mediana, em minutos úteis. `null` sem nenhum lead medido. */
  medianaMinutosUteis: z.number().min(0).nullable(),
  medidos: contagem,
  aguardando: contagem,
  semHorario: contagem,
});

export const respostaEquipeJornada = z.object({
  jornada,
  tempoPrimeiroContato: respostaTempoPrimeiroContato,
  leadsParados: contagem,
  tarefasAtrasadas: contagem,
});

export const respostaEquipeAtendente = z.object({
  jornada,
  /** `null`: leads sem responsável (ex.: na fila sem ninguém). */
  responsavelId: z.string().nullable(),
  responsavelNome: z.string().nullable(),
  entradas: contagem,
  ganhos: contagem,
  perdidos: contagem,
  medianaMinutosUteis: z.number().min(0).nullable(),
  /** O n da mediana: leads do período com tempo útil medido. */
  medidos: contagem,
  leadsParados: contagem,
  tarefasAtrasadas: contagem,
});

export const respostaPainelEquipe = z.object({
  escopo: z.enum(ESCOPOS_PAINEL_API),
  periodo,
  /** Instante de referência dos números "agora" (leads parados, tarefas atrasadas). */
  referencia: z.string(),
  porJornada: z.array(respostaEquipeJornada),
  porAtendente: z.array(respostaEquipeAtendente),
});

export type ConsultaPainelFunil = z.infer<typeof consultaPainelFunil>;
export type ConsultaPainelEquipe = z.infer<typeof consultaPainelEquipe>;
export type RespostaPainelFunil = z.infer<typeof respostaPainelFunil>;
export type RespostaPainelEquipe = z.infer<typeof respostaPainelEquipe>;
export type RespostaNumerosFunil = z.infer<typeof respostaNumerosFunil>;
export type RespostaEquipeAtendente = z.infer<typeof respostaEquipeAtendente>;
export type AgrupamentoFunilApi = (typeof AGRUPAMENTOS_FUNIL_API)[number];

// ---------------------------------------------------------------------------------------------
// Definição e fonte de cada KPI (mostradas na tela ao passar o mouse e no foco do teclado).
// Fonte única para a API (teste `kpi_tem_definicao`) e para o CRM.

export const KPIS_PAINEL = {
  entradas: {
    nome: "Entradas",
    definicao:
      "Leads que entraram no período (data em que o lead foi criado pela captação ou pelo cadastro), contados por jornada.",
    fonte: "Banco do CRM: leads do atendimento (data de criação), funil do atendimento.",
  },
  novos: {
    nome: "Novos",
    definicao: "Dos leads que entraram no período, quantos estão hoje numa etapa de categoria base Novo.",
    fonte: "Banco do CRM: etapa atual do lead e a categoria base dela, funil do atendimento.",
  },
  emAndamento: {
    nome: "Em andamento",
    definicao: "Dos leads que entraram no período, quantos estão hoje numa etapa de categoria base Em andamento.",
    fonte: "Banco do CRM: etapa atual do lead e a categoria base dela, funil do atendimento.",
  },
  ganhos: {
    nome: "Ganhos",
    definicao:
      "Dos leads que entraram no período, quantos estão hoje numa etapa de categoria base Ganho, em qualquer funil. Não é venda registrada.",
    fonte: "Banco do CRM: etapa atual do lead e a categoria base dela, funil do atendimento.",
  },
  perdidos: {
    nome: "Perdidos",
    definicao: "Dos leads que entraram no período, quantos estão hoje numa etapa de categoria base Perdido.",
    fonte: "Banco do CRM: etapa atual do lead e a categoria base dela, funil do atendimento.",
  },
  conversao: {
    nome: "Conversão",
    definicao:
      "Ganhos ÷ entradas do período, na mesma jornada. Conta a categoria base Ganho, então funis com etapas de nomes diferentes são contados da mesma forma. Sem entradas, não é calculada. Leads recentes ainda podem mudar de etapa, então a comparação com o período anterior favorece o período mais antigo.",
    fonte: "Banco do CRM: funil do atendimento (categoria base da etapa atual).",
  },
  tempoPrimeiroContato: {
    nome: "Tempo até o primeiro contato",
    definicao:
      "Mediana, em minutos úteis, entre a entrada do lead e a conclusão da primeira tarefa dele, com o número de leads medidos ao lado. Só conta o horário de atendimento da fila atual do lead (horário de Brasília). Feriados contam como dia útil, pois não há calendário aprovado. Leads que entraram no período.",
    fonte: "Banco do CRM: tarefas do lead e horário da fila atual dele, equipe do atendimento.",
  },
  aguardandoPrimeiroContato: {
    nome: "Aguardando primeiro contato",
    definicao: "Leads que entraram no período e ainda não têm nenhuma tarefa concluída.",
    fonte: "Banco do CRM: tarefas do lead, equipe do atendimento.",
  },
  semHorario: {
    nome: "Sem horário para medir",
    definicao:
      "Leads que entraram no período com primeiro contato feito, mas cuja fila atual não tem horário de atendimento (ou o lead está sem fila): o tempo útil não pode ser medido e fica fora da mediana.",
    fonte: "Banco do CRM: horário da fila atual do lead, equipe do atendimento.",
  },
  leadsParados: {
    nome: "Leads parados",
    definicao:
      "Agora: leads abertos (categoria Novo ou Em andamento) sem próxima ação em dia, ou seja, sem tarefa aberta ou com a tarefa aberta vencida. Um limite de dias parado ainda não foi definido pela gestão: [PENDENTE].",
    fonte: "Banco do CRM: etapa atual e tarefa aberta do lead, equipe do atendimento.",
  },
  tarefasAtrasadas: {
    nome: "Tarefas atrasadas",
    definicao:
      "Agora: tarefas abertas com vencimento já passado, de leads abertos. Cada tarefa conta uma vez, mesmo que o alerta de prazo tenha saído mais de uma vez.",
    fonte: "Banco do CRM: tarefas do atendimento (contagem distinta por tarefa), equipe do atendimento.",
  },
} as const satisfies Record<string, { nome: string; definicao: string; fonte: string }>;

export type KpiPainel = keyof typeof KPIS_PAINEL;

// --- Empresas do portfólio (plano 004, Tarefa H): `GET /painel/empresas` e `GET /painel/empresas/:id`.
// Só agregados e nomes de catálogo (nunca nome, telefone ou e-mail de pessoa). As PESSOAS de cada
// empresa vêm de `POST /atendimento/contatos/busca` (Tarefa G), não daqui.

/** Contagens por jornada: só as jornadas que quem pede pode ver (ausentes = fora do escopo). */
export const abertosPorJornadaApi = z.object({
  AFILIADO: z.number().int().min(0).optional(),
  EMPRESA: z.number().int().min(0).optional(),
  COMPRADOR_PARCEIRO: z.number().int().min(0).optional(),
});

/** Cartão da lista. `afiliadosInteressados` só vem para CEO e gestor de afiliados (D10). */
export const resumoEmpresa = z.strictObject({
  contaId: id,
  nome: z.string(),
  tipo: z.enum(TIPOS_CONTA_API),
  codigoFrente: z.enum(CODIGOS_FRENTE_API).nullable(),
  ofertas: z.array(z.string()),
  abertosPorJornada: abertosPorJornadaApi,
  afiliadosInteressados: z.number().int().min(0).optional(),
});

/**
 * Detalhe: o cartão mais a visão geral (nível de portal, campanhas e chaves ativas). Os três campos
 * de operação não saem para o gestor de afiliados (decisão M4, 06/12/2026).
 */
export const resumoEmpresaDetalhe = resumoEmpresa.extend({
  nivelPortal: z.enum(NIVEIS_PORTAL_API).nullable().optional(),
  campanhas: z.array(z.string()).optional(),
  chavesAtivas: z.number().int().min(0).optional(),
});

export const respostaListaEmpresas = z.strictObject({
  itens: z.array(resumoEmpresa),
  total: z.number().int().min(0),
});

export const paramsEmpresa = z.strictObject({ id });

export type ResumoEmpresa = z.infer<typeof resumoEmpresa>;
export type ResumoEmpresaDetalhe = z.infer<typeof resumoEmpresaDetalhe>;
export type RespostaListaEmpresas = z.infer<typeof respostaListaEmpresas>;

// --- Afiliados (plano 005, Fase 2, Tarefa G): `GET /painel/afiliados`. Só CEO e gestor de afiliados.
// Só agregados, por período de recebimento do cadastro. Nunca soma com EMPRESA ou COMPRADOR_PARCEIRO.

/** `GET /painel/afiliados`: período fechado [inicio, fim] em datas locais. */
export const consultaPainelAfiliados = z.strictObject({ inicio: dataLocal, fim: dataLocal });

export const KPIS_PAINEL_AFILIADOS = {
  cadastros: {
    nome: "Cadastros",
    definicao:
      "Leads da Renda Mosaico (afiliados) recebidos no período, pela data em que a captação os recebeu. Não inclui empresas nem compradores.",
    fonte: "Banco do CRM: leads AFILIADO (data de criação), atendimento.",
  },
  emAvaliacao: {
    nome: "Em avaliação",
    definicao: "Dos cadastros do período, quantos estão hoje em avaliação ou com complemento pedido.",
    fonte: "Banco do CRM: estado atual da avaliação, afiliados.",
  },
  semAvaliacao: {
    nome: "Sem avaliação aberta",
    definicao: "Dos cadastros do período, quantos ainda não tiveram a avaliação aberta na ficha.",
    fonte: "Banco do CRM: avaliação do lead (ausente), afiliados.",
  },
  aprovados: {
    nome: "Aprovados, aguardando liberação",
    definicao:
      "Dos cadastros do período, quantos estão hoje aprovados e aguardando a liberação manual no Sistema Comercial Mosaico. Aprovar não é liberar.",
    fonte: "Banco do CRM: estado atual da avaliação, afiliados.",
  },
  recusados: {
    nome: "Recusados",
    definicao: "Dos cadastros do período, quantos estão hoje recusados.",
    fonte: "Banco do CRM: estado atual da avaliação, afiliados.",
  },
  liberados: {
    nome: "Liberados",
    definicao:
      "Dos cadastros do período, quantos têm a liberação confirmada no CRM pelo CEO. Não é venda nem comissão.",
    fonte: "Banco do CRM: confirmação de liberação, afiliados.",
  },
  tempoMedioAvaliacaoHoras: {
    nome: "Tempo médio de avaliação",
    definicao:
      "Média, em horas corridas (não úteis), entre o recebimento do cadastro e a primeira decisão de aprovar ou recusar. Conta só os cadastros do período que já têm essa decisão. Reabrir a avaliação não muda a primeira decisão.",
    fonte: "Banco do CRM: data de criação do lead e data da primeira decisão da avaliação, afiliados.",
  },
  mornos: {
    nome: "Mornos",
    definicao:
      "Dos cadastros do período, quantos têm o sinal de interesse (clique em \"Quero indicar\") gravado. O sinal fica separado da frente confirmada.",
    fonte: "Banco do CRM: sinal de interesse do lead AFILIADO, atendimento.",
  },
  frios: {
    nome: "Frios",
    definicao: "Dos cadastros do período, quantos não têm o sinal de interesse gravado.",
    fonte: "Banco do CRM: sinal de interesse do lead AFILIADO, atendimento.",
  },
} as const satisfies Record<string, { nome: string; definicao: string; fonte: string }>;

export type KpiPainelAfiliados = keyof typeof KPIS_PAINEL_AFILIADOS;

const definicaoKpi = z.object({ nome: z.string(), definicao: z.string(), fonte: z.string() });

export const respostaPainelAfiliados = z.strictObject({
  periodo,
  cadastros: contagem,
  emAvaliacao: contagem,
  semAvaliacao: contagem,
  aprovados: contagem,
  recusados: contagem,
  liberados: contagem,
  /** Média em horas corridas. `null` sem nenhum cadastro do período com decisão. */
  tempoMedioAvaliacaoHoras: z.number().min(0).nullable(),
  mornos: contagem,
  frios: contagem,
  definicoes: z.record(z.string(), definicaoKpi),
});

export type ConsultaPainelAfiliados = z.infer<typeof consultaPainelAfiliados>;
export type RespostaPainelAfiliados = z.infer<typeof respostaPainelAfiliados>;
