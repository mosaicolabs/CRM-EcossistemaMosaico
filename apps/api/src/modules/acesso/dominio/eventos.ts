/** Os dados dos eventos levam só o id do usuário: e-mail e idExterno são lidos na hora de processar. */
export const USUARIO_CONVIDADO = "UsuarioConvidado";
export const USUARIO_DESATIVADO = "UsuarioDesativado";
/** Contas de portal (plano 006, Tarefa A): só ids, nunca e-mail. */
export const CONTA_PORTAL_CONVIDADA = "ContaPortalConvidada";
export const CONTA_PORTAL_BLOQUEADA = "ContaPortalBloqueada";

export interface DadosUsuarioConvidado {
  usuarioId: string;
}
export interface DadosUsuarioDesativado {
  usuarioId: string;
}
export interface DadosContaPortalConvidada {
  contaPortalId: string;
}
export interface DadosContaPortalBloqueada {
  contaPortalId: string;
}

/** Ações gravadas na auditoria. */
export const ACOES_AUDITORIA = {
  convidado: "usuario.convidado",
  perfilAlterado: "usuario.perfil_alterado",
  contasAlteradas: "usuario.contas_alteradas",
  desativado: "usuario.desativado",
  vinculado: "usuario.vinculado",
  primeiroCeoCriado: "usuario.primeiro_ceo_criado",
  contaPortalConvidada: "portal.conta_convidada",
  contaPortalVinculada: "portal.conta_vinculada",
  contaPortalBloqueada: "portal.conta_bloqueada",
  contaPortalLiberada: "portal.conta_liberada",
} as const;
