import type { Id } from "@mosaico-crm/kernel";
import type { CategoriaBase } from "./funil.js";
import type { Jornada } from "./tipos.js";

/** Evento do plano mestre: o lead mudou de etapa. */
export const ETAPA_ALTERADA = "EtapaAlterada";
/** Evento do plano mestre: o lead ganhou responsável (distribuição ou redistribuição). */
export const LEAD_ATRIBUIDO = "LeadAtribuido";
/** O lead foi para a `FilaReserva` (ninguém da fila disponível ou fila fora de operação). Alerta os gestores. */
export const LEAD_NA_RESERVA = "LeadNaReserva";
/** Evento do plano mestre: a tarefa aberta do lead venceu. Alerta o responsável e os gestores. */
export const PRAZO_ESTOURADO = "PrazoEstourado";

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

export const MOTIVOS_ATRIBUICAO = ["ATRIBUICAO_INICIAL", "REDISTRIBUICAO_MANUAL", "REDISTRIBUICAO_AUTOMATICA"] as const;
export type MotivoAtribuicao = (typeof MOTIVOS_ATRIBUICAO)[number];

/** Dados do `LeadAtribuido`: só ids e enums. */
export interface DadosLeadAtribuido {
  leadId: Id;
  responsavelId: Id;
  /** A fila de origem do lead ou a `FilaReserva`. */
  filaUsada: Id;
  jornada: Jornada;
  contaId: Id;
  motivo: MotivoAtribuicao;
  responsavelAnteriorId: Id | null;
  /** Quem redistribuiu (manual); `null` na distribuição e na redistribuição automática. */
  atorId: Id | null;
}

export const MOTIVOS_RESERVA = ["NINGUEM_DISPONIVEL", "FILA_FORA_DE_OPERACAO"] as const;
export type MotivoReserva = (typeof MOTIVOS_RESERVA)[number];

/** Dados do `LeadNaReserva`: só ids e enums. */
export interface DadosLeadNaReserva {
  leadId: Id;
  /** Fila de origem do lead (a da chave). */
  filaId: Id;
  /** `null` só se a reserva ainda não existe (nenhum CEO ativo no seed). */
  filaReservaId: Id | null;
  /** O CEO dono da reserva, ou `null` se não há CEO ativo (o lead fica sem dono, nunca perdido). */
  responsavelId: Id | null;
  jornada: Jornada;
  contaId: Id;
  motivo: MotivoReserva;
  /** Gestores a alertar (CEO ativo e o gestor da jornada/conta). */
  gestorIds: Id[];
}

/** Dados do `PrazoEstourado`: só ids e o instante do vencimento. */
export interface DadosPrazoEstourado {
  tarefaId: Id;
  leadId: Id;
  /** Atendente a alertar (`null` se o lead está sem dono). */
  responsavelId: Id | null;
  filaId: Id | null;
  naReserva: boolean;
  jornada: Jornada;
  contaId: Id;
  vencimento: string;
  /** Gestores a alertar (CEO ativo e o gestor da jornada/conta). */
  gestorIds: Id[];
}

/** Evento do plano 006 (Tarefa C): o lead de comprador foi entregue ao parceiro. Só ids. */
export const LEAD_ENTREGUE = "LeadEntregue";

export interface DadosLeadEntregue {
  leadId: Id;
  contaId: Id;
  entreguePorId: Id;
}
