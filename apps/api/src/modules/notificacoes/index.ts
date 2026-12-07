// API pública do módulo `notificacoes` (T1.8): avisos internos do canal CRM (schema
// `notificacoes`) e o tempo real (D5). Outros módulos e a camada HTTP só importam por aqui.
export { AlcancePorAtendimento } from "./adaptadores/alcance-por-atendimento.js";
export { OuvinteTempoRealPostgres, type OpcoesOuvinte } from "./adaptadores/ouvinte-tempo-real-postgres.js";
export { RepositorioAvisosPrisma } from "./adaptadores/repositorio-avisos-prisma.js";
export { TempoRealPorNotify } from "./adaptadores/tempo-real-notify.js";
export { criarManipuladoresNotificacoes } from "./entrada/manipuladores.js";
export { criarRotasNotificacoes, paraRespostaAviso, type CasosDeUsoNotificacoes } from "./entrada/rotas.js";
export {
  ServidorTempoReal,
  type DependenciasServidorTempoReal,
  type OpcoesTempoReal,
  type RegistroTempoReal,
} from "./entrada/servidor-tempo-real.js";
export {
  Avisos,
  AvisosDeEventos,
  Notificacoes,
  codigoDoErro,
  type AlcanceDosLeads,
  type DadosAviso,
  type DependenciasNotificacoes,
  type DestinoAviso,
  type PaginaDeAvisos,
  type RegistroNotificacoes,
  type RepositorioAvisos,
  type TempoReal,
} from "./casos-de-uso/index.js";
export {
  CANAIS_AVISO,
  CANAL_TEMPO_REAL,
  TIPOS_AVISO,
  TIPOS_SINAL,
  codificarSinal,
  lerSinal,
  novoAviso,
  type Aviso,
  type CanalAviso,
  type MensagemTempoReal,
  type Sinal,
  type TipoAviso,
  type TipoSinal,
} from "./dominio/index.js";

// Avisos ao parceiro (plano 006, Tarefa D): portal e e-mail, com porta de e-mail (falso e Resend).
export { AvisosAoParceiro, type DependenciasAvisosAoParceiro, type EventoAvisoParceiro } from "./casos-de-uso/avisos-ao-parceiro.js";
export { AvisosDoPortal } from "./casos-de-uso/avisos-do-portal.js";
export { SemearModelos } from "./casos-de-uso/semear-modelos.js";
export { ErroDeEmail, type CodigoErroEmail } from "./casos-de-uso/portas-parceiro.js";
export type {
  ContaPortalAtiva,
  ContasPortalAtivas,
  EnvioDeEmail,
  MensagemEmail,
  PaginaDeAvisosPortal,
  RegistroAvisosParceiro,
  RepositorioAvisosPortal,
  RepositorioEnvios,
  RepositorioModelos,
} from "./casos-de-uso/portas-parceiro.js";
export { ContasPortalAtivasPorAcesso } from "./adaptadores/destinatarios-por-acesso.js";
export { EmailFalso, type EnvioRegistrado } from "./adaptadores/email-falso.js";
export { EmailResend, type OpcoesEmailResend } from "./adaptadores/email-resend.js";
export { RepositorioAvisosPortalPrisma } from "./adaptadores/repositorio-avisos-portal-prisma.js";
export { RepositorioEnviosPrisma } from "./adaptadores/repositorio-envio-email-prisma.js";
export { RepositorioModelosPrisma } from "./adaptadores/modelos-prisma.js";
export { criarManipuladoresAvisosParceiro } from "./entrada/manipuladores.js";
export {
  cortarAvisoPortal,
  type AvisoParaParceiro,
  type NivelAviso,
} from "./dominio/corte-por-nivel.js";
export {
  CHAVES_MODELO_AVISO,
  montarAvisoParceiro,
  type ChaveModeloAviso,
  type ModeloMensagem,
} from "./dominio/modelo-mensagem.js";
export {
  CANAIS_AVISO_PARCEIRO,
  TIPOS_AVISO_PORTAL,
  type AvisoPortal,
  type CanalAvisoParceiro,
  type TipoAvisoPortal,
} from "./dominio/aviso-portal.js";
