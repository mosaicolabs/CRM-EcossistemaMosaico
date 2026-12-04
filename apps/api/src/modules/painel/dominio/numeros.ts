/** Situação atual dos leads que entraram num período, pela categoria base da etapa. */
export interface NumerosFunil {
  entradas: number;
  novos: number;
  emAndamento: number;
  ganhos: number;
  perdidos: number;
  /** Ganhos ÷ entradas (0 a 1); `null` sem entradas. Nunca soma jornadas. */
  conversao: number | null;
}

export type ContagensFunil = Omit<NumerosFunil, "conversao">;

export const contagensZeradas = (): ContagensFunil => ({ entradas: 0, novos: 0, emAndamento: 0, ganhos: 0, perdidos: 0 });

/** Completa a conversão pela categoria base GANHO (funis diferentes são contados da mesma forma). */
export function comConversao(c: ContagensFunil): NumerosFunil {
  return { ...c, conversao: c.entradas === 0 ? null : c.ganhos / c.entradas };
}
