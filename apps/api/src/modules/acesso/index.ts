// API pública do módulo `acesso`. Outros módulos e a camada HTTP só importam por aqui.
export { IdentidadeClerk, type OpcoesIdentidadeClerk } from "./adaptadores/identidade-clerk.js";
export { criarRotasAcesso, type CasosDeUsoAcesso } from "./entrada/rotas.js";
export { AuditoriaPrisma } from "./adaptadores/auditoria-prisma.js";
export { RepositorioUsuariosPrisma } from "./adaptadores/repositorio-usuarios-prisma.js";
export {
  AlterarContasDoGestor,
  AlterarPerfil,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ListarUsuarios,
  ObterUsuarioAtual,
  criarManipuladoresAcesso,
  exigir,
  type Auditoria,
  type DependenciasAcesso,
  type DependenciasManipuladores,
  type EntradaAlterarContas,
  type EntradaAlterarPerfil,
  type EntradaConvidarUsuario,
  type EntradaCriarPrimeiroCeo,
  type EntradaDesativarUsuario,
  type EntradaListarUsuarios,
  type EntradaObterUsuarioAtual,
  type Identidade,
  type RegistroDeAuditoria,
  type RepositorioUsuarios,
  type SituacaoDaCarteira,
  type DependenciasAcessoComContas,
  type VerificadorDeContas,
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
