/** Jornadas que a porta pública recebe (mesmos nomes do catálogo e do atendimento). */
export const JORNADAS = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"] as const;
export type Jornada = (typeof JORNADAS)[number];
