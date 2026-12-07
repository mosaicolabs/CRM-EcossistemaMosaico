// API pública do módulo `painel` (T1.9): funil e equipe, só leitura. O módulo lê apenas as visões
// do schema `painel` (R6) e não importa casos de uso de outros módulos (teste de arquitetura).
export { LeitorPainelPrisma } from "./adaptadores/leitor-painel-prisma.js";
export { LeitorEmpresasPrisma } from "./adaptadores/leitor-empresas-prisma.js";
export { LeitorPainelAfiliadosPrisma } from "./adaptadores/leitor-painel-afiliados-prisma.js";
export { LeitorLandingsPortalPrisma } from "./adaptadores/leitor-painel-portal-prisma.js";
export { LeitorVendasPortalPrisma } from "./adaptadores/leitor-vendas-portal-prisma.js";
export { atorPainelDe, criarRotasPainel, type CasosDeUsoPainel } from "./entrada/rotas.js";
export {
  PainelDoPortal,
  type DependenciasPainelPortal,
  type FunilPortalLido,
  type LandingLida,
  type LeitorLandingsPortal,
  type LinhaFunilPortalLida,
  type PedidoPainelPortal,
  type ResumoPortalLido,
  Empresas,
  Painel,
  PainelAfiliados,
  type LeitorPainelAfiliados,
  type ResumoAfiliadosLido,
  type AgrupamentoFunil,
  type LeitorEmpresas,
  type LinhaEmpresaLida,
  type ConsultaEquipe,
  type ConsultaFunil,
  type DependenciasPainel,
  type EquipeAtendenteLida,
  type EquipeJornadaLida,
  type LeitorPainel,
  type LinhaFunilLida,
  type PedidoPainel,
} from "./casos-de-uso/index.js";
export {
  JORNADAS_PAINEL,
  LIMITE_DIAS_PERIODO,
  jornadasDaEmpresa,
  resolverEscopoEmpresas,
  veAfiliadosDaEmpresa,
  type EscopoEmpresas,
  jornadasVisiveis,
  resolverEscopo,
  resolverAcessoAfiliados,
  resolverPeriodos,
  type AtorPainel,
  type EscopoPainel,
  type FiltrosPainel,
  type JornadaPainel,
  type Periodo,
  type PeriodosDoPainel,
} from "./dominio/index.js";
