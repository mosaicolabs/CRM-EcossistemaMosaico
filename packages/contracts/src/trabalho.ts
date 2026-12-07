import { z } from "zod";
import { limiteMaximoListagem } from "./acesso.js";
import { JORNADAS_API } from "./catalogo.js";
import { CATEGORIAS_BASE_API, ESTADOS_LEAD_API, LIMITE_MOTIVO_PERDA_API } from "./funis.js";
import { TIPOS_TAREFA_API, proximaAcaoApi } from "./tarefas.js";

/**
 * Contratos do trabalho no lead (T1.6), em `/api/crm/v1/atendimento`: fila de leads com os filtros
 * da T1.7, ficha, linha do tempo, notas, conclusão de tarefa e "minhas tarefas de hoje". Tudo
 * filtrado no servidor pela visibilidade de quem chama. Na URL só entram ids e valores fixos,
 * nunca nome, telefone ou e-mail. Consultas e corpos estritos: campo extra é recusado.
 */

export const LIMITE_NOTA_API = 2000;

const id = z.uuid();
const jornada = z.enum(JORNADAS_API);
/** Booleano da query string: só os textos `true` e `false` (sem coerção de `"0"`, `""`, arrays). */
const booleanoDaQuery = z.enum(["true", "false"]).transform((v) => v === "true");
const paginacao = {
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
};

export const paramsTarefa = z.strictObject({ id });

/** `GET /leads`: filtros da fila (T1.7). Todos opcionais e combinados com E. */
export const consultaListarLeads = z.strictObject({
  ...paginacao,
  jornada: jornada.optional(),
  contaId: id.optional(),
  campanhaId: id.optional(),
  nichoId: id.optional(),
  etapaId: id.optional(),
  responsavelId: id.optional(),
  prazoEstourado: booleanoDaQuery.optional(),
  morno: booleanoDaQuery.optional(),
  naReserva: booleanoDaQuery.optional(),
});
export const consultaMinhasTarefas = z.strictObject({ ...paginacao });

/** `POST /leads/:id/notas`. A nota pode ter dado pessoal: nunca vai para log, evento ou URL. */
export const corpoAdicionarNota = z.strictObject({ texto: z.string().min(1).max(LIMITE_NOTA_API) });

/**
 * `POST /tarefas/:id/concluir`: no máximo um de `proxima` (o lead segue aberto) ou `encerramento`
 * (o lead vai para uma etapa GANHO/PERDIDO do funil dele; PERDIDO exige `motivo`). Corpo vazio só
 * vale com o lead já encerrado.
 */
export const corpoConcluirTarefa = z
  .strictObject({
    proxima: proximaAcaoApi.optional(),
    encerramento: z.strictObject({ etapaId: id, motivo: z.string().max(LIMITE_MOTIVO_PERDA_API).optional() }).optional(),
  })
  .refine((c) => !(c.proxima && c.encerramento), { message: "proxima ou encerramento", path: ["encerramento"] });

// ---------------------------------------------------------------------------------------------
// Respostas

export const respostaTarefaResumo = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_TAREFA_API),
  descricao: z.string(),
  vencimento: z.string(),
  prazoEstourado: z.boolean(),
});

export const respostaLeadResumo = z.object({
  id: z.string(),
  jornada,
  contaId: z.string(),
  ofertaId: z.string(),
  campanhaId: z.string().nullable(),
  nichoId: z.string().nullable(),
  funilId: z.string(),
  etapaId: z.string(),
  categoriaBase: z.enum(CATEGORIAS_BASE_API),
  estado: z.enum(ESTADOS_LEAD_API),
  responsavelId: z.string().nullable(),
  filaId: z.string().nullable(),
  naReserva: z.boolean(),
  nome: z.string().nullable(),
  morno: z.boolean(),
  criadoEm: z.string(),
  tarefa: respostaTarefaResumo.nullable(),
});
export const respostaListaLeads = z.object({
  itens: z.array(respostaLeadResumo),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});

const detalhesAfiliado = z.object({
  jornada: z.literal("AFILIADO"),
  nome: z.string(),
  cidade: z.string(),
  uf: z.string(),
  vendas: z.string(),
  segmentos: z.array(z.string()),
  frente: z.string(),
  pagamento: z.string(),
  comoConheceu: z.string(),
  indicacao: z.string().nullable(),
  interesse: z.object({ produto: z.string(), origem: z.string(), em: z.string() }).nullable(),
});
const detalhesEmpresa = z.object({
  jornada: z.literal("EMPRESA"),
  nome: z.string(),
  empresa: z.string(),
  servico: z.string(),
  objetivo: z.string(),
});
const detalhesComprador = z.object({
  jornada: z.literal("COMPRADOR_PARCEIRO"),
  nome: z.string(),
  respostas: z.record(z.string(), z.string()).nullable(),
});

export const respostaAtribuicaoDoLead = z.object({
  reciboId: z.string(),
  recebidoEm: z.string(),
  origem: z.string().nullable(),
  utm: z.object({
    source: z.string().nullable(),
    medium: z.string().nullable(),
    campaign: z.string().nullable(),
    content: z.string().nullable(),
    term: z.string().nullable(),
  }),
  fbclid: z.string().nullable(),
  gclid: z.string().nullable(),
  landingId: z.string().nullable(),
});

export const respostaTarefa = z.object({
  id: z.string(),
  leadId: z.string(),
  tipo: z.enum(TIPOS_TAREFA_API),
  descricao: z.string(),
  vencimento: z.string(),
  estado: z.enum(["ABERTA", "CONCLUIDA", "CANCELADA"]),
  prazoEstouradoEm: z.string().nullable(),
  encerradaEm: z.string().nullable(),
  criadoEm: z.string(),
});

/** Ficha do lead. `possivelMesmoContato.visiveis` só lista registros que o leitor também enxerga. */
/** Quem move a etapa de um lead (plano 006, D10): a Mosaico, ou o parceiro (só no nível 3, depois da entrega). */
export const CONTROLES_ETAPA_API = ["MOSAICO", "PARCEIRO"] as const;

export const respostaFichaLead = z.object({
  lead: respostaLeadResumo,
  motivoPerda: z.string().nullable(),
  contato: z.object({ telefone: z.string().nullable(), email: z.string().nullable() }).nullable(),
  detalhes: z.discriminatedUnion("jornada", [detalhesAfiliado, detalhesEmpresa, detalhesComprador]).nullable(),
  atribuicoes: z.array(respostaAtribuicaoDoLead),
  tarefaAberta: respostaTarefa.nullable(),
  possivelMesmoContato: z.object({ visiveis: z.array(z.string()), haOutrosRelacionados: z.boolean() }),
  /** Data da entrega ao parceiro (`null` enquanto o lead não foi entregue). */
  entregueEm: z.string().nullable(),
  /** Quem move a etapa agora, calculado pelo nível atual da conta (plano 006, D10). */
  controleEtapa: z.enum(CONTROLES_ETAPA_API),
});

export const TIPOS_ITEM_LINHA_API = [
  "RECEBIDO",
  "REENVIO",
  "ATRIBUICAO",
  "REDISTRIBUICAO",
  "ETAPA",
  "NOTA",
  "TAREFA_CRIADA",
  "TAREFA_CONCLUIDA",
  "TAREFA_CANCELADA",
] as const;

/**
 * Item da linha do tempo: `tipo`, `id`, `em` e os campos do tipo (todos opcionais aqui; a tela lê
 * pelo `tipo`). O texto da nota só aparece no item NOTA.
 */
export const respostaItemLinha = z.object({
  tipo: z.enum(TIPOS_ITEM_LINHA_API),
  id: z.string(),
  em: z.string(),
  referenciaId: z.string().optional(),
  responsavelId: z.string().nullable().optional(),
  responsavelAnteriorId: z.string().nullable().optional(),
  filaId: z.string().nullable().optional(),
  naReserva: z.boolean().optional(),
  motivo: z.string().nullable().optional(),
  atorId: z.string().nullable().optional(),
  /** Movimento feito pelo portal: a conta do parceiro (nunca a pessoa). */
  atorContaPortalId: z.string().nullable().optional(),
  /** Correção do gestor (o motivo, texto livre, não sai na linha do tempo). */
  correcaoGestor: z.boolean().optional(),
  etapaAnteriorId: z.string().nullable().optional(),
  etapaId: z.string().nullable().optional(),
  autorId: z.string().optional(),
  texto: z.string().optional(),
  tipoTarefa: z.enum(TIPOS_TAREFA_API).optional(),
  descricao: z.string().optional(),
  vencimento: z.string().optional(),
});
export const respostaLinhaDoTempo = z.object({ leadId: z.string(), itens: z.array(respostaItemLinha) });

export const respostaNota = z.object({ id: z.string(), leadId: z.string(), autorId: z.string(), texto: z.string(), criadoEm: z.string() });

export const respostaConclusaoTarefa = z.object({ concluida: respostaTarefa, proxima: respostaTarefa.nullable() });

export const respostaTarefaDoDia = z.object({
  tarefa: respostaTarefaResumo,
  lead: z.object({ id: z.string(), jornada, contaId: z.string(), etapaId: z.string(), nome: z.string().nullable() }),
});
export const respostaMinhasTarefas = z.object({
  itens: z.array(respostaTarefaDoDia),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});

/** Alcance de quem chama a fila: CEO (TUDO), gestor de afiliados (JORNADA), gestor de parceiro (CONTAS), atendente (FILAS). */
export const ESCOPOS_FILA_API = ["TUDO", "JORNADA", "CONTAS", "FILAS"] as const;
const rotulo = z.object({ id: z.string(), nome: z.string() });

/**
 * `GET /rotulos-da-fila`: nomes de conta, campanha, nicho e etapa que quem chama pode filtrar,
 * sempre dentro da visibilidade dele. Sem dado pessoal. O gestor de parceiro com mais de uma
 * conta usa `contas` no seletor D7.
 */
export const respostaRotulosDaFila = z.object({
  escopo: z.enum(ESCOPOS_FILA_API),
  jornada: jornada.nullable(),
  /** Jornadas que o perfil alcança (abas de Contatos e filtros): as das filas em que está, no atendente. */
  jornadas: z.array(jornada),
  contas: z.array(rotulo),
  campanhas: z.array(rotulo),
  nichos: z.array(rotulo),
  etapas: z.array(
    z.object({ id: z.string(), nome: z.string(), categoriaBase: z.enum(CATEGORIAS_BASE_API), funilId: z.string(), funilNome: z.string() }),
  ),
});

export type ConsultaListarLeads = z.infer<typeof consultaListarLeads>;
export type CorpoConcluirTarefa = z.infer<typeof corpoConcluirTarefa>;
export type RespostaLeadResumo = z.infer<typeof respostaLeadResumo>;
export type RespostaListaLeads = z.infer<typeof respostaListaLeads>;
export type RespostaFichaLead = z.infer<typeof respostaFichaLead>;
export type RespostaItemLinha = z.infer<typeof respostaItemLinha>;
export type RespostaLinhaDoTempo = z.infer<typeof respostaLinhaDoTempo>;
export type RespostaNota = z.infer<typeof respostaNota>;
export type RespostaTarefa = z.infer<typeof respostaTarefa>;
export type RespostaConclusaoTarefa = z.infer<typeof respostaConclusaoTarefa>;
export type RespostaMinhasTarefas = z.infer<typeof respostaMinhasTarefas>;
export type RespostaRotulosDaFila = z.infer<typeof respostaRotulosDaFila>;
