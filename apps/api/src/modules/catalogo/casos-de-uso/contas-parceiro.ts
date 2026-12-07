import type { Id, Transacao } from "@mosaico-crm/kernel";
import type { CodigoFrente } from "../dominio/tipos.js";
import type { RepositorioCatalogo } from "./portas.js";

/** Conta de parceiro vista de fora do catálogo: só o id e a frente (nada de nome nem portal). */
export interface ContaParceiroResumo {
  id: Id;
  codigoFrente: CodigoFrente | null;
}

/** Conta de parceiro para a lista do direcionamento (Tarefa E): id, nome e frente. Nada de portal nem contato. */
export interface ContaParceiraLista {
  id: Id;
  nome: string;
  codigoFrente: CodigoFrente | null;
}

/** Teto da lista de parceiros: são poucas contas; passar disso exige paginar a tela de aprovação. */
export const LIMITE_CONTAS_PARCEIRAS = 200;

/**
 * Leitura pública das contas de PARCEIRO por ids (plano 005, Tarefa C), para o direcionamento do
 * `afiliados`. Reaproveita `buscarContasPorIds`. A conta não tem estado próprio no catálogo: "ativa"
 * é existir e ser do tipo PARCEIRO. Ids inexistentes ou de conta interna ficam de fora.
 */
export class ContasParceiroAtivas {
  constructor(private readonly repo: Pick<RepositorioCatalogo, "buscarContasPorIds" | "listarContas">) {}

  /** Todas as contas de PARCEIRO, com nome e frente, na ordem do catálogo (Tarefa E). */
  async listarParceiras(): Promise<ContaParceiraLista[]> {
    const pagina = await this.repo.listarContas({ tipo: "PARCEIRO", limite: LIMITE_CONTAS_PARCEIRAS, deslocamento: 0 });
    return pagina.itens.map((c) => ({ id: c.id, nome: c.nome, codigoFrente: c.codigoFrente }));
  }

  async porIds(ids: readonly Id[], tx?: Transacao): Promise<ContaParceiroResumo[]> {
    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return [];
    const achadas = await this.repo.buscarContasPorIds(unicos, tx);
    return achadas.filter((c) => c.tipo === "PARCEIRO").map((c) => ({ id: c.id, codigoFrente: c.codigoFrente }));
  }
}
