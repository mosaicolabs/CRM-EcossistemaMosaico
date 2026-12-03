import type { Id } from "@mosaico-crm/kernel";
import type { CategoriaBase } from "./funil.js";
import type { Jornada } from "./tipos.js";

/** Evento do plano mestre: o lead mudou de etapa. */
export const ETAPA_ALTERADA = "EtapaAlterada";

/** Dados do `EtapaAlterada`: só ids, jornada e categorias. Nunca motivo, nome ou contato. */
export interface DadosEtapaAlterada {
  leadId: Id;
  jornada: Jornada;
  contaId: Id;
  funilId: Id;
  etapaAnteriorId: Id;
  categoriaAnterior: CategoriaBase;
  etapaId: Id;
  categoria: CategoriaBase;
}
