import type { Id } from "@mosaico-crm/kernel";
import type { IntervaloSemanal } from "./horario.js";

/** Versão do seed do atendimento. A marca fica em `atendimento.seed_aplicado`. */
export const VERSAO_SEED_ATENDIMENTO = 1;

/** Id fixo da `FilaReserva` (única). */
export const FILA_RESERVA_ID = "5eed000c-0000-4000-8000-000000000001" as Id;
export const NOME_FILA_RESERVA = "Fila reserva";

/**
 * EXEMPLO FICTÍCIO (D4): horário 8h–18h de segunda a sexta e prazo de 30 minutos. Só entra no
 * seed quando o ambiente é `development` ou `test` (crm_dev e crm_teste); nunca em produção.
 */
export const EXEMPLO_FICTICIO_HORARIO: readonly IntervaloSemanal[] = ([1, 2, 3, 4, 5] as const).map((dia) => ({
  dia,
  inicio: 8 * 60,
  fim: 18 * 60,
}));
export const EXEMPLO_FICTICIO_PRAZO_MIN = 30;
