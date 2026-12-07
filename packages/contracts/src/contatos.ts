import { z } from "zod";
import { FRENTES_AFILIADO } from "./captacao.js";
import { JORNADAS_API } from "./catalogo.js";
import { CATEGORIAS_BASE_API } from "./funis.js";
import { ESTADOS_AVALIACAO_API } from "./afiliados.js";

/**
 * Contatos (plano 004, Tarefa G): a base de pessoas captadas, separada por jornada, em
 * `POST /api/crm/v1/atendimento/contatos/busca`. A busca (nome, e-mail ou telefone) vai no CORPO,
 * nunca na URL nem em log (D8). A lista não traz telefone nem e-mail: ficam na ficha do lead.
 * Mesmo escopo de visibilidade da fila de leads; jornadas nunca se misturam na resposta.
 */

const id = z.uuid();
const jornada = z.enum(JORNADAS_API);

/** Situação da avaliação na lista de contatos: os estados da avaliação mais `SEM_AVALIACAO` (sem avaliação). */
export const SITUACOES_AVALIACAO_CONTATO = [...ESTADOS_AVALIACAO_API, "SEM_AVALIACAO"] as const;
export type SituacaoAvaliacaoContato = (typeof SITUACOES_AVALIACAO_CONTATO)[number];
const situacaoAvaliacaoContato = z.enum(SITUACOES_AVALIACAO_CONTATO);

/** Tamanho da busca em caracteres, depois de aparar as pontas. */
export const BUSCA_CONTATOS_MINIMO = 2;
export const BUSCA_CONTATOS_MAXIMO = 80;

const consultaContatosBase = z.strictObject({
  jornada,
  busca: z.string().trim().min(BUSCA_CONTATOS_MINIMO).max(BUSCA_CONTATOS_MAXIMO).optional(),
  contaId: id.optional(),
  frente: z.enum(FRENTES_AFILIADO).optional(),
  /** Com `frente`: inclui também quem clicou em "Quero indicar" para essa frente (aba Afiliados de Empresas). */
  incluirQueroIndicar: z.boolean().optional(),
  etapaCategoria: z.enum(CATEGORIAS_BASE_API).optional(),
  responsavelId: id.optional(),
  /** Só AFILIADO (Tarefa F): situação da avaliação do lead. */
  situacaoAvaliacao: situacaoAvaliacaoContato.optional(),
  /** Só AFILIADO (Tarefa F): aprovados com direcionamento vigente para esta conta. No corpo, nunca na URL. */
  contaDirecionadaId: id.optional(),
  pagina: z.number().int().min(1).max(1_000_000),
});

/** Os filtros de avaliação valem só com `jornada = "AFILIADO"`; em outra jornada a resposta é 400 VALIDACAO. */
export const consultaContatos = consultaContatosBase.superRefine((consulta, ctx) => {
  if (consulta.jornada === "AFILIADO") return;
  if (consulta.situacaoAvaliacao !== undefined) {
    ctx.addIssue({ code: "custom", path: ["situacaoAvaliacao"], message: "Filtro só na jornada de afiliados." });
  }
  if (consulta.contaDirecionadaId !== undefined) {
    ctx.addIssue({ code: "custom", path: ["contaDirecionadaId"], message: "Filtro só na jornada de afiliados." });
  }
});

/** Linha da lista: sem telefone nem e-mail. `nome` é dado pessoal (só na resposta, nunca em URL ou log). */
export const itemContato = z.strictObject({
  leadId: id,
  nome: z.string().nullable(),
  /** Cidade/UF do afiliado, empresa do lead de empresa ou conta do comprador. */
  rotuloSecundario: z.string().nullable(),
  conta: z.string(),
  oferta: z.string(),
  etapa: z.strictObject({ nome: z.string(), categoriaBase: z.enum(CATEGORIAS_BASE_API) }),
  responsavel: z.string().nullable(),
  ultimaAtividadeEm: z.iso.datetime(),
  origem: z.string().nullable(),
  /** Só na jornada AFILIADO (`SEM_AVALIACAO` sem avaliação); `null` nas outras jornadas. */
  situacaoAvaliacao: situacaoAvaliacaoContato.nullable(),
});

export const respostaContatos = z.strictObject({
  itens: z.array(itemContato),
  total: z.number().int().min(0),
  pagina: z.number().int().min(1),
});

export type ConsultaContatos = z.infer<typeof consultaContatos>;
export type ItemContato = z.infer<typeof itemContato>;
export type RespostaContatos = z.infer<typeof respostaContatos>;
