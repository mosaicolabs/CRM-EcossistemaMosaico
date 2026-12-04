/** Os dados dos eventos levam só o id do usuário: e-mail e idExterno são lidos na hora de processar. */
export const USUARIO_CONVIDADO = "UsuarioConvidado";
export const USUARIO_DESATIVADO = "UsuarioDesativado";

export interface DadosUsuarioConvidado {
  usuarioId: string;
}
export interface DadosUsuarioDesativado {
  usuarioId: string;
}

/** Ações gravadas na auditoria. */
export const ACOES_AUDITORIA = {
  convidado: "usuario.convidado",
  perfilAlterado: "usuario.perfil_alterado",
  contasAlteradas: "usuario.contas_alteradas",
  desativado: "usuario.desativado",
  vinculado: "usuario.vinculado",
  primeiroCeoCriado: "usuario.primeiro_ceo_criado",
} as const;
