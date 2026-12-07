import type { Perfil } from "./perfil.js";

export type Capacidade =
  | "usuarios.gerenciar"
  | "auditoria.ver"
  | "catalogo.configurar"
  | "filas.configurar"
  | "funis.configurar"
  | "leads.ver"
  | "leads.trabalhar"
  | "afiliados.avaliar"
  | "afiliados.liberar"
  | "painel.ver"
  | "portal.gerenciar";

export const TODAS_AS_CAPACIDADES: readonly Capacidade[] = [
  "usuarios.gerenciar",
  "auditoria.ver",
  "catalogo.configurar",
  "filas.configurar",
  "funis.configurar",
  "leads.ver",
  "leads.trabalhar",
  "afiliados.avaliar",
  "afiliados.liberar",
  "painel.ver",
  "portal.gerenciar",
];

/**
 * Matriz do plano mestre. O GESTOR_PARCEIRO tem escopo de contas (carteira); o escopo do
 * atendente por fila chega na Fase 1.
 */
export const CAPACIDADES_POR_PERFIL: Readonly<Record<Perfil, readonly Capacidade[]>> = {
  CEO: TODAS_AS_CAPACIDADES,
  GESTOR_PARCEIRO: ["leads.ver", "leads.trabalhar", "painel.ver"],
  GESTOR_AFILIADOS: ["afiliados.avaliar", "leads.ver", "leads.trabalhar", "painel.ver"],
  ATENDENTE: ["leads.ver", "leads.trabalhar"],
};

export function perfilTemCapacidade(perfil: Perfil, capacidade: Capacidade): boolean {
  return CAPACIDADES_POR_PERFIL[perfil].includes(capacidade);
}
