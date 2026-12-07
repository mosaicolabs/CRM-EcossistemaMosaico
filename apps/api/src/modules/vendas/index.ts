// API pública do módulo `vendas` (plano 006, Tarefa C): venda mínima, registrada na transação de
// quem move o lead (parceiros e atendimento). Não lê tabelas de outros módulos.
export { CancelarVendaDoLead, type DependenciasCancelamento } from "./casos-de-uso/cancelar-venda-do-lead.js";
export { RegistrarVenda, type DadosRegistroVenda, type DependenciasVendas } from "./casos-de-uso/registrar-venda.js";
export { ConflitoDeUnicidadeVenda, type AuditoriaVendas, type RepositorioVendas } from "./casos-de-uso/portas.js";
export { RepositorioVendasPrisma } from "./adaptadores/repositorio-vendas-prisma.js";
export { VENDA_REGISTRADA, type DadosVendaRegistrada } from "./dominio/eventos.js";
export { ESTADOS_VENDA, ORIGENS_VENDA, cancelarVenda, novaVenda, type EstadoVenda, type OrigemVenda, type Registrante, type Venda } from "./dominio/venda.js";
