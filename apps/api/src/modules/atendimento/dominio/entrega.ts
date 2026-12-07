import { conflito, falha, ok, type Resultado } from "@mosaico-crm/kernel";
import type { EstadoLead, Lead } from "./lead.js";
import { HORIZONTE_PROXIMA_MS } from "./trabalho.js";

/**
 * Entrega ao parceiro e controle da etapa (plano 006, Tarefa C; D9 e D10). Domínio puro: sem banco,
 * sem relógio próprio (o instante chega por parâmetro), sem nível de portal lido aqui (quem chama lê).
 */

/** Níveis do portal, como o `catalogo` os define (`Conta.nivelPortal`). Literais para não importar o catálogo. */
export type NivelPortal = "1_AGREGADO" | "2_LISTA" | "3_STATUS";

/** Quem move a etapa de um lead entregue: a Mosaico, ou o parceiro (só no nível 3). */
export type ControleDaEtapa = "MOSAICO" | "PARCEIRO";

/** Descrição da tarefa de acompanhamento criada pela entrega (texto interno da operação). */
export const DESCRICAO_ACOMPANHAMENTO_ENTREGA = "Acompanhar o lead entregue ao parceiro";

/**
 * D10: depois da entrega, se o nível ATUAL da conta é `3_STATUS`, quem move é o parceiro. Calculado
 * na hora: rebaixar a conta devolve o controle à Mosaico. Sem entrega, a Mosaico move.
 */
export function controleDaEtapa(lead: Pick<Lead, "entregueEm">, nivelAtual: NivelPortal | null): ControleDaEtapa {
  return lead.entregueEm !== null && nivelAtual === "3_STATUS" ? "PARCEIRO" : "MOSAICO";
}

/**
 * Só lead de COMPRADOR_PARCEIRO, aberto e ainda não entregue. A ordem das checagens é a da
 * mensagem: jornada, depois já entregue, depois encerrado.
 */
export function podeEntregar(lead: Pick<Lead, "jornada" | "entregueEm">, estado: EstadoLead): Resultado<true> {
  if (lead.jornada !== "COMPRADOR_PARCEIRO") {
    return conflito("JORNADA_SEM_ENTREGA", "Só leads de comprador de parceiro podem ser entregues.");
  }
  if (lead.entregueEm !== null) return conflito("LEAD_JA_ENTREGUE", "O lead já foi entregue ao parceiro.");
  if (estado !== "ABERTO") return conflito("LEAD_ENCERRADO", "O lead já está encerrado.");
  return ok(true);
}

/** O acompanhamento vence no futuro, em até um ano (a mesma janela da próxima ação). */
export function validarAcompanhamento(acompanharEm: Date, agora: Date): Resultado<Date> {
  const venc = acompanharEm.getTime();
  if (Number.isNaN(venc) || venc <= agora.getTime() || venc > agora.getTime() + HORIZONTE_PROXIMA_MS) {
    return falha("VALIDACAO", "O acompanhamento precisa vencer no futuro (até um ano).", { campo: "acompanharEm" });
  }
  return ok(acompanharEm);
}

/** Motivo do movimento de venda: a venda só nasce com valor inteiro e maior que zero (R$ 0,00 não é venda). */
export function validarValorVenda(valorCentavos: unknown): Resultado<number> {
  if (typeof valorCentavos !== "number" || !Number.isInteger(valorCentavos) || valorCentavos <= 0) {
    return falha("VALIDACAO", "Informe o valor da venda em centavos, maior que zero.", {
      campo: "valorCentavos",
      motivo: "VENDA_EXIGE_VALOR",
    });
  }
  return ok(valorCentavos);
}
