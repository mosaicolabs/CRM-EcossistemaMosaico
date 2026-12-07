import { z } from "zod";
import { limiteMaximoListagem } from "./acesso.js";

/**
 * Contratos dos avisos internos (T1.8), em `/api/crm/v1/notificacoes`, e do canal em tempo real
 * (D5), em `/api/crm/v1/tempo-real`. O aviso e o canal só carregam ids e tipos: o conteúdo (nome,
 * contato, etapa) é lido pelas rotas do atendimento, com as checagens de visibilidade de sempre.
 */

const id = z.uuid();
const instante = z.iso.datetime({ offset: true });
const booleanoDaQuery = z.enum(["true", "false"]).transform((v) => v === "true");

/** Tipos de aviso do canal `CRM`. Os canais seguintes (e-mail, WhatsApp) chegam em T3.5 e T4.6. */
export const TIPOS_AVISO_API = ["LEAD_ATRIBUIDO", "PRAZO_ESTOURADO", "LEAD_NA_RESERVA", "LEAD_REENVIADO", "AFILIADO_APROVADO"] as const;
export type TipoAvisoApi = (typeof TIPOS_AVISO_API)[number];

/** `GET /notificacoes/avisos`: os avisos de quem chama, do mais novo ao mais antigo. */
export const consultaListarAvisos = z.strictObject({
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
  naoLidos: booleanoDaQuery.optional(),
});
export type ConsultaListarAvisos = z.infer<typeof consultaListarAvisos>;

export const paramsAviso = z.strictObject({ id });

export const respostaAviso = z.strictObject({
  id,
  tipo: z.enum(TIPOS_AVISO_API),
  canal: z.literal("CRM"),
  /** O lead do aviso. Abrir a ficha passa pela visibilidade do atendimento (pode dar 404). */
  leadId: id,
  criadoEm: instante,
  lidoEm: instante.nullable(),
});
export type RespostaAviso = z.infer<typeof respostaAviso>;

export const respostaListaAvisos = z.strictObject({
  itens: z.array(respostaAviso),
  total: z.number().int().min(0),
  /** Quantos avisos de quem chama ainda não foram lidos (para o contador do sino). */
  naoLidos: z.number().int().min(0),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type RespostaListaAvisos = z.infer<typeof respostaListaAvisos>;

/** `GET /operacao/outbox/falhou` (só o CEO, M8): sem payload e sem o texto do último erro. */
export const consultaOutboxFalhou = z.strictObject({
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});
export const respostaEventoOutboxFalhou = z.strictObject({
  id,
  tipo: z.string(),
  tentativas: z.number().int().min(0),
  ocorridoEm: instante,
  /** Instante em que a última tentativa foi agendada (`proximaTentativaEm` do outbox). */
  ultimaTentativaAgendadaEm: instante,
});
export const respostaOutboxFalhou = z.strictObject({
  itens: z.array(respostaEventoOutboxFalhou),
  total: z.number().int().min(0),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export type RespostaOutboxFalhou = z.infer<typeof respostaOutboxFalhou>;

// ---------------------------------------------------------------------------------------------
// Tempo real (WebSocket, D5)
// ---------------------------------------------------------------------------------------------

export const ROTA_TEMPO_REAL = "/api/crm/v1/tempo-real";
/** Prazo para a primeira mensagem (`autenticar`) chegar depois da conexão. */
export const PRAZO_AUTENTICACAO_TEMPO_REAL_MS = 5000;
/** Tamanho máximo de uma mensagem do cliente (o token do Clerk cabe com folga). */
export const LIMITE_MENSAGEM_TEMPO_REAL_BYTES = 8192;
export const LIMITE_TOKEN_TEMPO_REAL = 4096;

/**
 * Códigos de fechamento do servidor. 1000–1015 são do protocolo; 4000–4999, da aplicação.
 * O cliente reconecta (com espera crescente) em todos, menos `SEM_PERMISSAO`.
 */
export const FECHAMENTOS_TEMPO_REAL = {
  /** Servidor encerrando (reinício, deploy). Reconectar. */
  ENCERRANDO: 1001,
  /** Mensagem maior que o limite (gerado pelo `ws`). */
  GRANDE_DEMAIS: 1009,
  /** Provedor de identidade indisponível agora. Reconectar depois. */
  INDISPONIVEL: 1013,
  /** Mensagem fora do protocolo (formato, tipo, binário, comando desconhecido). */
  MENSAGEM_INVALIDA: 4000,
  /** A mensagem `autenticar` não chegou no prazo. */
  SEM_AUTENTICACAO: 4001,
  /** Mensagens demais em pouco tempo. */
  LIMITE: 4008,
  /** Token inválido ou expirado sem renovação. Pegar um token novo e reconectar. */
  SESSAO_INVALIDA: 4401,
  /** Sem perfil ativo no CRM (inclusive usuário desativado). Não reconectar. */
  SEM_PERMISSAO: 4403,
} as const;

/**
 * Mensagens do cliente. A primeira tem de ser `autenticar` (o token NUNCA vai na URL). Depois,
 * só `autenticar` de novo (renovar o token antes de expirar, mesmo usuário) e `ping`. Qualquer
 * outra coisa fecha a conexão: o canal não aceita comandos.
 */
export const mensagemClienteTempoReal = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("autenticar"), token: z.string().min(1).max(LIMITE_TOKEN_TEMPO_REAL) }),
  z.strictObject({ tipo: z.literal("ping") }),
]);
export type MensagemClienteTempoReal = z.infer<typeof mensagemClienteTempoReal>;

/**
 * Tipos de mensagem do servidor:
 * - `autenticado`: a conexão foi aceita (id = id opaco da conexão);
 * - `aviso`: há um aviso novo (id = id do aviso; o conteúdo vem do `GET /notificacoes/avisos`);
 * - `ressincronizar`: o servidor pode ter perdido sinais (reconexão interna): refazer as consultas;
 * - `pong`: resposta ao `ping` (id = id da conexão).
 */
export const TIPOS_MENSAGEM_TEMPO_REAL = ["autenticado", "aviso", "ressincronizar", "pong"] as const;
export type TipoMensagemTempoReal = (typeof TIPOS_MENSAGEM_TEMPO_REAL)[number];

/** Toda mensagem do servidor é só `{tipo, id}`: nunca nome, contato ou texto. */
export const mensagemServidorTempoReal = z.strictObject({
  tipo: z.enum(TIPOS_MENSAGEM_TEMPO_REAL),
  id,
});
export type MensagemServidorTempoReal = z.infer<typeof mensagemServidorTempoReal>;
