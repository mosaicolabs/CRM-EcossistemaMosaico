import type { Id } from "@mosaico-crm/kernel";

/**
 * Porta do Sistema Comercial Mosaico (plano 005, Tarefa D; D13). O CRM só informa que um afiliado
 * aprovado foi liberado. Sem campo de login nem e-mail do Sistema Comercial (dado pessoal sem
 * necessidade): o afiliado é identificado pelos ids do CRM.
 */
export interface AfiliadoParaLiberar {
  avaliacaoId: Id;
  leadId: Id;
  /** Contas de parceiro do direcionamento (D11). */
  contaIds: Id[];
}

export interface SistemaComercial {
  /**
   * Registra a liberação. O adaptador manual só devolve "registrado", sem abrir rede.
   *
   * ATENÇÃO (condição da T7.4): hoje `Liberacao` chama esta porta DENTRO da transação, com a linha da
   * avaliação travada. A implementação real NÃO pode fazer I/O nessa transação. Na T7.4 a liberação
   * deve confirmar a liberação, gravar o evento no outbox e só depois do commit chamar o Sistema
   * Comercial, com retentativa. Direcionamento vazio falha fechado (nunca libera sem conta).
   */
  liberarAfiliado(afiliado: AfiliadoParaLiberar): Promise<{ registrado: true }>;
}
