// API pública do módulo `parceiros` (plano 006, Tarefa B): política do portal e leituras por nível.
// Lê leads pelo `atendimento`, números pelo `painel` e landings/referências pelo `catalogo`, sempre
// pelas APIs públicas deles. A conta vem sempre da sessão do portal.
export { NIVEIS_PARCEIRO, PoliticaPortal, type AcaoPortal, type NivelParceiro, type SessaoDoPortal } from "./dominio/politica.js";
export { ConsultasPortal, type DependenciasConsultasPortal, type FiltrosPortal } from "./casos-de-uso/consultas-portal.js";
export type { LeadsDaConta, NumerosDaConta, PedidoLeadsDaConta, PedidoNumerosDaConta, ReferenciasDaConta } from "./casos-de-uso/portas.js";
export { LeadsDaContaPorAtendimento } from "./adaptadores/leads-por-atendimento.js";
export { NumerosDaContaPorPainel } from "./adaptadores/numeros-por-painel.js";
export { ReferenciasDaContaPorCatalogo } from "./adaptadores/landings-por-catalogo.js";
export { Portal, type AtorDoPortal, type DependenciasPortal, type EtapasDoPortal, type MovimentoDoLeadPortal, type PedidoMoverEtapa, type PedidoRegistrarVenda, type RegistrarVendaDoPortal, type SessaoAgente, type VendaRegistradaPeloPortal } from "./casos-de-uso/acoes-portal.js";
export { criarRotasParceiros } from "./entrada/rotas.js";
