import { falha, novoId, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";

/**
 * Venda (plano 006, Tarefa C; D12): mínimo. Venda só existe com registro explícito de quem tem
 * autoridade: no portal, o nível 3 registra, com valor. Proposta não é venda. Domínio puro.
 */

export const ORIGENS_VENDA = ["PORTAL", "GESTOR", "CONTRATO_SERVICO", "SISTEMA_COMERCIAL"] as const;
export type OrigemVenda = (typeof ORIGENS_VENDA)[number];

export const ESTADOS_VENDA = ["REGISTRADA", "CANCELADA"] as const;
export type EstadoVenda = (typeof ESTADOS_VENDA)[number];

export const TIPOS_REGISTRANTE = ["CONTA_PORTAL", "USUARIO"] as const;
export type TipoRegistrante = (typeof TIPOS_REGISTRANTE)[number];

export interface Registrante {
  tipo: TipoRegistrante;
  /** A conta do portal (nunca a pessoa) ou o usuário interno. */
  id: Id;
}

export interface Venda {
  id: Id;
  origem: OrigemVenda;
  estado: EstadoVenda;
  leadId: Id;
  contaId: Id;
  valorCentavos: number;
  registradaPor: Registrante;
  registradaEm: Date;
  canceladaEm: Date | null;
  /** Motivo da correção (texto livre): só aqui, nunca em log, evento ou auditoria. */
  motivoCancelamento: string | null;
}

export function novaVenda(
  dados: { origem: OrigemVenda; leadId: Id; contaId: Id; valorCentavos: unknown; registradaPor: Registrante },
  relogio: Relogio,
): Resultado<Venda> {
  if (!ORIGENS_VENDA.includes(dados.origem)) return falha("VALIDACAO", "Origem de venda inválida.", { campo: "origem" });
  const valor = dados.valorCentavos;
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor <= 0) {
    return falha("VALIDACAO", "Informe o valor da venda em centavos, maior que zero.", {
      campo: "valorCentavos",
      motivo: "VENDA_EXIGE_VALOR",
    });
  }
  return ok({
    id: novoId(),
    origem: dados.origem,
    estado: "REGISTRADA",
    leadId: dados.leadId,
    contaId: dados.contaId,
    valorCentavos: valor,
    registradaPor: dados.registradaPor,
    registradaEm: relogio.agora(),
    canceladaEm: null,
    motivoCancelamento: null,
  });
}

/** Cancela a venda (correção do gestor, ou o lead saiu de GANHO). O motivo fica só na venda. */
export function cancelarVenda(v: Venda, motivo: string, relogio: Relogio): Venda {
  return { ...v, estado: "CANCELADA", canceladaEm: relogio.agora(), motivoCancelamento: motivo };
}
