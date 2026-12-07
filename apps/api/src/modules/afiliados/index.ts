// API pública do módulo `afiliados` (Fase 2, Tarefa A): critérios, avaliação e seed dos critérios.
// Outros módulos e a camada HTTP só importam por aqui.
export { AutorizacaoAfiliadosPorAcesso } from "./adaptadores/autorizacao-por-acesso.js";
export { LeitorDeAfiliadoPorAtendimento } from "./adaptadores/leitor-de-afiliado-por-atendimento.js";
export { RepositorioAfiliadosPrisma } from "./adaptadores/repositorio-afiliados-prisma.js";
export { criarRotasAfiliados, type CasosDeUsoAfiliados } from "./entrada/rotas.js";
export {
  Avaliacao,
  ConflitoDeUnicidade,
  Criterios,
  RegrasNota,
  SemearCriterios,
  auditar,
  type AtorAfiliados,
  type AuditoriaAfiliados,
  type AutorizacaoAfiliados,
  type AvaliacaoResumo,
  type DependenciasAfiliados,
  type EntradaSalvarCriterio,
  type LeadParaAvaliacao,
  type LeitorDeAfiliado,
  type MarcacaoResumo,
  type NotaResumo,
  type RepositorioAfiliados,
} from "./casos-de-uso/index.js";
export {
  CAMPOS_NOTA,
  LIMITE_PONTOS,
  Nota,
  VALORES_DO_FORMULARIO,
  calcularNota,
  validarRegraNota,
  type CampoNota,
  type DadosAfiliadoParaNota,
  type NotaCalculada,
  type NotaDaAvaliacao,
  type ParcelaNota,
  type PesosRegraNota,
  type RegraNota,
} from "./dominio/index.js";
export {
  CRITERIOS_EXEMPLO_FICTICIO,
  ESTADOS_AVALIACAO,
  LIMITE_DESCRICAO_CRITERIO,
  LIMITE_NOME_CRITERIO,
  LIMITE_OBSERVACAO,
  VALORES_MARCACAO,
  alterarCriterio,
  criarCriterio,
  estadoMarcavel,
  transicaoPermitida,
  type AvaliacaoDoLead,
  type Criterio,
  type DadosCriterio,
  type EstadoAvaliacao,
  type JornadaDoLead,
  type MarcacaoDoCriterio,
  type TransicaoDaAvaliacao,
  type ValorMarcacao,
} from "./dominio/index.js";
