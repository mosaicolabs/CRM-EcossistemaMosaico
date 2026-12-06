// API pública do módulo `captacao` (T1.4): a porta pública de leads, com recibos, idempotência,
// atribuição e limite de envios (schema `captacao`). Outros módulos e a camada HTTP só importam por aqui.
export { AtendimentoPorModulo } from "./adaptadores/atendimento-por-modulo.js";
export { ChavesPorCatalogo } from "./adaptadores/chaves-por-catalogo.js";
export { ContadorDeLimitePrisma } from "./adaptadores/contador-de-limite-prisma.js";
export { LeitorAtribuicoesPrisma, type AtribuicaoDaEntrada } from "./adaptadores/leitor-atribuicoes-prisma.js";
export { RepositorioCaptacaoPrisma } from "./adaptadores/repositorio-captacao-prisma.js";
export {
  VerificadorAntiRoboDeTeste,
  criarVerificadorAntiRobo,
  type AmbienteDaApi,
} from "./adaptadores/verificador-antirobo-de-teste.js";
export {
  ROTA_LEADS_PUBLICA,
  identidadeDoIp,
  criarRotasPublicas,
  type ConfigPortaPublica,
  type DependenciasRotasPublicas,
} from "./entrada/rotas-publicas.js";
export {
  CRON_LIMPAR_LIMITES,
  TAREFA_LIMPAR_LIMITES,
  registrarTarefasCaptacao,
  type ExecutorDeTarefasDaCaptacao,
} from "./entrada/tarefas.js";
export {
  ReceberLead,
  criarManipuladoresCaptacao,
  type AtendimentoDaCaptacao,
  type ChaveDaCaptacao,
  type ChavesDeFormulario,
  type ComandoReceberLead,
  type ContadorDeLimite,
  type ContatoInformado,
  type ContextoReceberLead,
  type DependenciasCaptacao,
  type DetalhesInformados,
  type ErroCaptacao,
  type PoliticaDeCaptacao,
  type RepositorioCaptacao,
  type VerificadorAntiRobo,
} from "./casos-de-uso/index.js";
export {
  LEAD_RECEBIDO,
  gerarProtocolo,
  jsonCanonico,
  type Atribuicao,
  type DadosLeadRecebido,
  type Recibo,
  type RegistroIdempotencia,
} from "./dominio/index.js";
