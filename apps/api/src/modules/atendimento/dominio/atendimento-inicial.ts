import type { Id } from "@mosaico-crm/kernel";
import type { CategoriaBase } from "./funil.js";
import type { IntervaloSemanal } from "./horario.js";

/**
 * Versão do seed do atendimento. A marca fica em `atendimento.seed_aplicado`.
 * v1: fila reserva. v2: funil padrão (T1.3).
 */
export const VERSAO_SEED_ATENDIMENTO = 2;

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

/** Id fixo do funil `PADRAO` (único). */
export const FUNIL_PADRAO_ID = "5eed000c-0000-4000-8000-000000000101" as Id;
export const NOME_FUNIL_PADRAO = "Funil padrão";

/**
 * EXEMPLO FICTÍCIO: etapas do funil padrão até a gestão aprovar as reais. Cada etapa nasce com
 * `exemploFicticio = true`; o CEO renomeia, reordena, cria, exclui e aprova pela tela. Ids fixos
 * para o seed ser estável. Vale em todos os ambientes (sem funil o lead não tem etapa de entrada).
 */
export const EXEMPLO_FICTICIO_ETAPAS_PADRAO: readonly { id: Id; nome: string; categoriaBase: CategoriaBase }[] = [
  { id: "5eed000c-0000-4000-8000-000000000111" as Id, nome: "Novo", categoriaBase: "NOVO" },
  { id: "5eed000c-0000-4000-8000-000000000112" as Id, nome: "Em contato", categoriaBase: "EM_ANDAMENTO" },
  { id: "5eed000c-0000-4000-8000-000000000113" as Id, nome: "Qualificado", categoriaBase: "EM_ANDAMENTO" },
  { id: "5eed000c-0000-4000-8000-000000000114" as Id, nome: "Ganho", categoriaBase: "GANHO" },
  { id: "5eed000c-0000-4000-8000-000000000115" as Id, nome: "Perdido", categoriaBase: "PERDIDO" },
];
