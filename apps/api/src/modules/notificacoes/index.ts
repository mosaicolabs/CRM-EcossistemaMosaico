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
