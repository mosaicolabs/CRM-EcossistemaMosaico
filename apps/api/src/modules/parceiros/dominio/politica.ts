import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";

/**
 * Política do portal do parceiro (plano 006, Tarefa B). Domínio puro: não importa banco, HTTP nem
 * o `acesso`. A sessão chega já lida do banco do CRM (`SessaoPortal` do `acesso`, na entrada), e
 * aqui entra só o que a decisão precisa: a conta e o nível.
 */

export const NIVEIS_PARCEIRO = ["1_AGREGADO", "2_LISTA", "3_STATUS"] as const;
export type NivelParceiro = (typeof NIVEIS_PARCEIRO)[number];

export type AcaoPortal = "ver_numeros" | "ver_leads" | "mover_etapa" | "registrar_venda";

/** Quem pede, como a sessão do portal o entrega: a conta e o nível atuais do catálogo. */
export interface SessaoDoPortal {
  contaId: Id;
  nivel: NivelParceiro;
}

/** Ações por nível, acumuladas: cada nível herda o anterior. */
const ACOES_POR_NIVEL: Record<NivelParceiro, readonly AcaoPortal[]> = {
  "1_AGREGADO": ["ver_numeros"],
  "2_LISTA": ["ver_numeros", "ver_leads"],
  "3_STATUS": ["ver_numeros", "ver_leads", "mover_etapa", "registrar_venda"],
};

/**
 * Decide o acesso do parceiro. A conta da sessão é a única que existe para ele: um alvo de outra
 * conta responde `NAO_ENCONTRADO` (igual a um id inexistente, sem revelar o nível dela).
 */
export const PoliticaPortal = {
  permitir(sessao: SessaoDoPortal, acao: AcaoPortal, alvo?: { contaId: Id }): Resultado<true> {
    if (alvo && alvo.contaId !== sessao.contaId) {
      return falha("NAO_ENCONTRADO", "Recurso não encontrado.");
    }
    if (!ACOES_POR_NIVEL[sessao.nivel].includes(acao)) {
      return falha("SEM_PERMISSAO", "Sem permissão para esta ação no seu nível de acesso.");
    }
    return ok(true);
  },

  /**
   * Devolve a consulta com a conta da SESSÃO, sobrescrevendo qualquer `contaId` recebido do cliente.
   * O cliente não escolhe a conta: quem escolhe é o banco do CRM.
   */
  filtrar<C extends object>(sessao: SessaoDoPortal, consulta: C): C & { contaId: Id } {
    return { ...consulta, contaId: sessao.contaId };
  },
};
