// API pública do módulo `atendimento`. Outros módulos e a camada HTTP só importam por aqui.
// Filas, carteiras, disponibilidade e horários (T1.2). Funis, leads, tarefas e linha do tempo
// entram nas tarefas seguintes da Fase 1.
export { AutorizacaoAtendimentoPorAcesso } from "./adaptadores/autorizacao-por-acesso.js";
export { ChavesPorCatalogo } from "./adaptadores/chaves-por-catalogo.js";
export { ContasPorCatalogo } from "./adaptadores/contas-por-catalogo.js";
export { DiretorioUsuariosPorAcesso } from "./adaptadores/diretorio-usuarios-por-acesso.js";
export { FUSO_OPERACAO, FusoSaoPaulo } from "./adaptadores/fuso-sao-paulo.js";
export { RepositorioAtendimentoPrisma } from "./adaptadores/repositorio-atendimento-prisma.js";
export { VerificadorDeFilaPorAtendimento } from "./adaptadores/verificador-de-fila-por-atendimento.js";
export { criarRotasAtendimento, type CasosDeUsoAtendimento } from "./entrada/rotas.js";
export {
  Filas,
  GerenciarAtendentes,
  GerenciarFilas,
  Horario,
  SemearAtendimento,
  type AtorAtendimento,
  type AuditoriaAtendimento,
  type AutorizacaoAtendimento,
  type ChavesDoCatalogo,
  type ContasDoCatalogo,
  type DependenciasAtendimento,
  type DestinoDaFila,
  type DestinoDeChaveAtiva,
  type DiretorioDeUsuarios,
  type EntradaAlterarDisponibilidade,
  type EntradaAlterarFila,
  type EntradaCriarFila,
  type EntradaDefinirHorarioFila,
  type EntradaDefinirHorarioTrabalho,
  type EntradaDefinirPrazoFila,
  type EntradaFila,
  type EntradaMembro,
  type EntradaSemearAtendimento,
  type MembroDaCarteira,
  type Pagina,
  type Paginacao,
  type RepositorioAtendimento,
  type ResultadoSemearAtendimento,
} from "./casos-de-uso/index.js";
export {
  ESTADOS_FILA,
  EXEMPLO_FICTICIO_HORARIO,
  EXEMPLO_FICTICIO_PRAZO_MIN,
  FILA_RESERVA_ID,
  JORNADAS,
  NOME_FILA_RESERVA,
  PRAZO_MAXIMO_MIN,
  VERSAO_SEED_ATENDIMENTO,
  dentroDaGrade,
  proximoInstanteUtilNaGrade,
  somarPrazoUtilNaGrade,
  validarGrade,
  type Atendente,
  type DataLocal,
  type DiaSemana,
  type EstadoFila,
  type Fila,
  type Fuso,
  type IntervaloSemanal,
  type Jornada,
} from "./dominio/index.js";
