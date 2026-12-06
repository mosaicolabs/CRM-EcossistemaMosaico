import { CATEGORIAS_BASE, type CategoriaBase } from "./funil.js";
import { JORNADAS, type Jornada } from "./tipos.js";

/** Uma linha de contagem: quantos leads de uma jornada estão em etapas de uma categoria base. */
export interface ContagemPorCategoria {
  jornada: Jornada;
  categoriaBase: CategoriaBase;
  total: number;
}

/** Métrica de uma jornada. Sempre rotulada pela jornada: nunca há soma entre jornadas. */
export interface MetricaDaJornada {
  jornada: Jornada;
  porCategoria: Record<CategoriaBase, number>;
  /** Total desta jornada (só dela). */
  total: number;
}

const zerado = (): Record<CategoriaBase, number> =>
  Object.fromEntries(CATEGORIAS_BASE.map((c) => [c, 0])) as Record<CategoriaBase, number>;

/**
 * Agrupa contagens por `categoriaBase`, separadas por jornada (as três sempre presentes, na ordem
 * de `JORNADAS`, com zeros). Os nomes das etapas não importam: funis diferentes somam pela
 * categoria. Função pura, reaproveitada pelo painel (Tarefa K).
 */
export function agruparPorCategoriaBase(linhas: readonly ContagemPorCategoria[]): MetricaDaJornada[] {
  return JORNADAS.map((jornada) => {
    const porCategoria = zerado();
    for (const l of linhas) {
      if (l.jornada === jornada) porCategoria[l.categoriaBase] += l.total;
    }
    const total = CATEGORIAS_BASE.reduce((s, c) => s + porCategoria[c], 0);
    return { jornada, porCategoria, total };
  });
}
