import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Junta classes condicionais e resolve conflitos do Tailwind. */
export function cn(...entradas: ClassValue[]): string {
  return twMerge(clsx(entradas));
}

/** Anel de foco padrão (2 px, afastamento de 2 px) para todo controle interativo. */
export const focoVisivel =
  "focus-visible:ring-2 focus-visible:ring-anel-foco focus-visible:ring-offset-2 focus-visible:ring-offset-fundo";
