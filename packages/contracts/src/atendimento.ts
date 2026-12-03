import { z } from "zod";
import { limiteMaximoListagem } from "./acesso.js";
import { JORNADAS_API } from "./catalogo.js";

/**
 * Contratos do atendimento (`/api/crm/v1/atendimento/*`): filas, carteiras, horários e prazo (só
 * CEO) e o interruptor do próprio atendente. Corpos estritos: campo extra é recusado.
 *
 * Horários: grade semanal no fuso America/Sao_Paulo. `dia` 0 = domingo … 6 = sábado; `inicio`
 * incluído e `fim` excluído, em "HH:MM" (`fim` pode ser "24:00"). Sem valor de fábrica (D4).
 */

export const ESTADOS_FILA_API = ["INATIVA", "ATIVA"] as const;
export const LIMITE_INTERVALOS_API = 28;
export const PRAZO_MAXIMO_MIN_API = 7 * 24 * 60;

const id = z.uuid();
const nome = z.string().max(120);
const jornada = z.enum(JORNADAS_API);
const hora = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/);

const naoVazio = <T extends z.ZodRawShape>(forma: T) =>
  z.strictObject(forma).refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });

export const intervaloApi = z.strictObject({ dia: z.number().int().min(0).max(6), inicio: hora, fim: hora });
export const gradeApi = z.array(intervaloApi).min(1).max(LIMITE_INTERVALOS_API);

export const paramsFila = z.strictObject({ id });
export const paramsMembro = z.strictObject({ id, usuarioId: id });
export const paramsAtendente = z.strictObject({ usuarioId: id });
export const consultaListarFilas = z.strictObject({
  limite: z.coerce.number().int().min(1).max(limiteMaximoListagem).default(20),
  deslocamento: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export const corpoCriarFila = z.strictObject({ nome, jornada, contas: z.array(id).min(1).max(20) });
export const corpoAlterarFila = naoVazio({ nome: nome.optional(), contas: z.array(id).min(1).max(20).optional() });
export const corpoDefinirHorario = z.strictObject({ intervalos: gradeApi });
export const corpoDefinirPrazo = z.strictObject({ minutos: z.number().int().min(1).max(PRAZO_MAXIMO_MIN_API) });
export const corpoAdicionarMembro = z.strictObject({ usuarioId: id });
export const corpoDisponibilidade = z.strictObject({ disponivel: z.boolean() });
/** Redistribuição automática por prazo estourado (T1.5); desligada por padrão. */
export const corpoAutoRedistribuicao = z.strictObject({ ligada: z.boolean() });
/** Redistribuição manual do lead pelo gestor (T1.5). */
export const corpoRedistribuir = z.strictObject({ responsavelId: id });

export const respostaFila = z.object({
  id: z.string(),
  nome: z.string(),
  reserva: z.boolean(),
  jornada: jornada.nullable(),
  contas: z.array(z.string()),
  horario: z.array(intervaloApi).nullable(),
  prazoPrimeiroContatoMin: z.number().int().nullable(),
  estado: z.enum(ESTADOS_FILA_API),
  autoRedistribuir: z.boolean(),
});
export const respostaListaFilas = z.object({
  itens: z.array(respostaFila),
  total: z.number().int(),
  limite: z.number().int(),
  deslocamento: z.number().int(),
});
export const respostaMembro = z.object({ usuarioId: z.string(), desde: z.string() });
export const respostaMembros = z.object({ itens: z.array(respostaMembro) });
export const respostaAtendente = z.object({
  usuarioId: z.string(),
  disponivel: z.boolean(),
  horarioTrabalho: z.array(intervaloApi).nullable(),
});

export const respostaRedistribuicao = z.object({
  leadId: z.string(),
  responsavelId: z.string(),
  filaUsada: z.string().nullable(),
  naReserva: z.boolean(),
});

export type IntervaloApi = z.infer<typeof intervaloApi>;
export type RespostaFila = z.infer<typeof respostaFila>;
export type RespostaMembro = z.infer<typeof respostaMembro>;
export type RespostaAtendente = z.infer<typeof respostaAtendente>;
export type CorpoCriarFila = z.infer<typeof corpoCriarFila>;
export type CorpoAlterarFila = z.infer<typeof corpoAlterarFila>;
export type CorpoDefinirHorario = z.infer<typeof corpoDefinirHorario>;
export type CorpoDefinirPrazo = z.infer<typeof corpoDefinirPrazo>;
export type CorpoAutoRedistribuicao = z.infer<typeof corpoAutoRedistribuicao>;
export type CorpoRedistribuir = z.infer<typeof corpoRedistribuir>;
export type RespostaRedistribuicao = z.infer<typeof respostaRedistribuicao>;
