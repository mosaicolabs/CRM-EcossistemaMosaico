import { z } from "zod";

/** Tarefa do lead (próxima ação) nos contratos do CRM (T1.6). */
export const TIPOS_TAREFA_API = ["PROXIMA_ACAO", "ACOMPANHAMENTO"] as const;
export const LIMITE_DESCRICAO_TAREFA_API = 300;

/**
 * A próxima ação: descrição (texto da equipe) e vencimento em ISO 8601 com fuso (`Z` ou `-03:00`).
 * O servidor exige vencimento futuro (até um ano) e descrição não vazia.
 */
export const proximaAcaoApi = z.strictObject({
  descricao: z.string().min(1).max(LIMITE_DESCRICAO_TAREFA_API),
  vencimento: z.iso.datetime({ offset: true }),
  tipo: z.enum(TIPOS_TAREFA_API).optional(),
});

export type ProximaAcaoApi = z.infer<typeof proximaAcaoApi>;
