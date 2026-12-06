import type { Id } from "@mosaico-crm/kernel";

/**
 * Entrada de um lead pela captação (T1.4). Aqui ficam os dados pessoais da jornada: eles moram
 * nas tabelas `lead_afiliado`, `lead_empresa`, `lead_comprador` e `contato_lead`, e nunca vão para
 * log, evento, auditoria ou URL. A base `Lead` continua sem dado pessoal.
 */

/** Contato já normalizado (D6): telefone só dígitos com o 55; e-mail em minúsculas, sem espaços. */
export interface ContatoDoLead {
  telefone: string | null;
  email: string | null;
}

export interface DetalhesAfiliado {
  jornada: "AFILIADO";
  nome: string;
  cidade: string;
  uf: string;
  vendas: string;
  segmentos: string[];
  /** Frente confirmada pela pessoa no formulário. */
  frente: string;
  pagamento: string;
  /** Como conheceu a Mosaico (campo `origem` do formulário; não é a atribuição de mídia). */
  comoConheceu: string;
  indicacao: string | null;
  /** Sinal "morno" (clique em "Quero indicar"), gravado separado da `frente`. */
  interesse: { produto: string; origem: string; em: Date } | null;
}

export interface DetalhesEmpresa {
  jornada: "EMPRESA";
  nome: string;
  empresa: string;
  servico: string;
  objetivo: string;
}

export interface DetalhesComprador {
  jornada: "COMPRADOR_PARCEIRO";
  nome: string;
  respostas: Record<string, string> | null;
}

export type DetalhesDoLead = DetalhesAfiliado | DetalhesEmpresa | DetalhesComprador;

export const TIPOS_HISTORICO = ["RECEBIDO", "REENVIO"] as const;
export type TipoHistorico = (typeof TIPOS_HISTORICO)[number];

/** Item do histórico de entradas (a linha do tempo da Tarefa G junta com os outros tipos). */
export interface ItemHistorico {
  id: Id;
  leadId: Id;
  tipo: TipoHistorico;
  /** O recibo da captação que originou a entrada. */
  referenciaId: Id;
  ocorridoEm: Date;
}

/**
 * Normaliza telefone (D6): só dígitos, sem o zero de tronco do DDD ("(021) 99999-9999" é o mesmo
 * contato de "(21) 99999-9999"); com 10 ou 11 dígitos recebe o prefixo 55. Mesma regra de
 * `digitosDoTelefone` no contrato público.
 */
export function normalizarTelefone(valor: string): string {
  const digitos = valor.replace(/\D/g, "").replace(/^0+/, "");
  return digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
}

/** Normaliza e-mail (D6): minúsculas e sem espaços nas pontas. */
export function normalizarEmail(valor: string): string {
  return valor.trim().toLowerCase();
}
