/** Jornadas do atendimento (mesmos valores do catálogo; cada módulo tem o seu tipo). */
export const JORNADAS = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] as const;
export type Jornada = (typeof JORNADAS)[number];

export const ESTADOS_FILA = ["INATIVA", "ATIVA"] as const;
export type EstadoFila = (typeof ESTADOS_FILA)[number];

export function ehJornada(valor: unknown): valor is Jornada {
  return typeof valor === "string" && (JORNADAS as readonly string[]).includes(valor);
}
