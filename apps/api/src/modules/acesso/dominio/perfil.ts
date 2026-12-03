export const PERFIS = ["CEO", "GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"] as const;
export type Perfil = (typeof PERFIS)[number];

export const ESTADOS_USUARIO = ["CONVIDADO", "ATIVO", "INATIVO"] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

export function ehPerfil(valor: unknown): valor is Perfil {
  return typeof valor === "string" && (PERFIS as readonly string[]).includes(valor);
}
