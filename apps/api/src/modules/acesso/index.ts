// API pública do módulo `acesso`. Outros módulos e a camada HTTP só importam por aqui.
export { AuditoriaEmMemoria } from "./adaptadores/auditoria-memoria.js";
export { AuditoriaPrisma } from "./adaptadores/auditoria-prisma.js";
export { IdentidadeDeTeste } from "./adaptadores/identidade-de-teste.js";
export { RepositorioUsuariosEmMemoria } from "./adaptadores/repositorio-usuarios-memoria.js";
export { RepositorioUsuariosPrisma } from "./adaptadores/repositorio-usuarios-prisma.js";
export {
  AlterarPerfil,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ObterUsuarioAtual,
  criarManipuladoresAcesso,
  exigir,
  type Auditoria,
  type DependenciasAcesso,
  type DependenciasManipuladores,
  type EntradaAlterarPerfil,
  type EntradaConvidarUsuario,
  type EntradaCriarPrimeiroCeo,
  type EntradaDesativarUsuario,
  type EntradaObterUsuarioAtual,
  type Identidade,
  type RegistroDeAuditoria,
  type RepositorioUsuarios,
} from "./casos-de-uso/index.js";
export {
  CAPACIDADES_POR_PERFIL,
  PERFIS,
  USUARIO_CONVIDADO,
  USUARIO_DESATIVADO,
  type Capacidade,
  type EstadoUsuario,
  type Perfil,
  type Usuario,
} from "./dominio/index.js";
