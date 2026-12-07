import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PARAM_PAGINA = "pagina";
/** Teto de página na URL: valor acima disso (ou inválido) vira a página 1, para não mandar deslocamento absurdo à API. */
const PAGINA_MAXIMA = 1000;

export interface OpcaoFiltro {
  valor: string;
  rotulo: string;
}

/**
 * Um filtro facetado. Só ids opacos (`id`, UUID) ou valores fixos (`opcao`): nunca nome, e-mail ou
 * telefone, porque o valor vai para a URL (D8). Valor que não passa nessa regra é ignorado.
 */
export interface DefFiltro {
  chave: string;
  rotulo: string;
  tipo: "id" | "opcao";
  opcoes: readonly OpcaoFiltro[];
}

export interface FiltrosTabela {
  definicoes: readonly DefFiltro[];
  /** Só os filtros válidos e marcados. */
  valores: Readonly<Record<string, string>>;
  ativos: number;
  definir: (chave: string, valor: string | null) => void;
  limpar: () => void;
}

function valido(def: DefFiltro, valor: string | null): valor is string {
  if (!valor) return false;
  return def.tipo === "id" ? UUID.test(valor) : def.opcoes.some((o) => o.valor === valor);
}

/**
 * Filtros e página da tabela na URL (`useSearchParams`), para voltar da ficha ou recarregar sem perder
 * o recorte. A busca por texto livre não passa por aqui: a tela a guarda em estado local e a envia por
 * POST, para não pôr nome, e-mail ou telefone na URL (D8).
 */
export function useTabelaNaUrl(definicoes: readonly DefFiltro[]): {
  filtros: FiltrosTabela;
  pagina: number;
  definirPagina: (pagina: number) => void;
} {
  const [params, setParams] = useSearchParams();

  const valores = useMemo(() => {
    const v: Record<string, string> = {};
    for (const def of definicoes) {
      const bruto = params.get(def.chave);
      if (valido(def, bruto)) v[def.chave] = bruto;
    }
    return v;
  }, [params, definicoes]);

  const bruta = Number(params.get(PARAM_PAGINA));
  const pagina = Number.isInteger(bruta) && bruta >= 1 && bruta <= PAGINA_MAXIMA ? bruta : 1;

  const definir = useCallback(
    (chave: string, valor: string | null) => {
      setParams(
        (atual) => {
          const novo = new URLSearchParams(atual);
          if (valor === null || valor === "") novo.delete(chave);
          else novo.set(chave, valor);
          novo.delete(PARAM_PAGINA);
          return novo;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const chaves = definicoes.map((d) => d.chave).join("|");
  const limpar = useCallback(() => {
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual);
        for (const chave of chaves.split("|")) if (chave) novo.delete(chave);
        novo.delete(PARAM_PAGINA);
        return novo;
      },
      { replace: true },
    );
  }, [setParams, chaves]);

  const definirPagina = useCallback(
    (p: number) => {
      setParams(
        (atual) => {
          const novo = new URLSearchParams(atual);
          if (p <= 1) novo.delete(PARAM_PAGINA);
          else novo.set(PARAM_PAGINA, String(p));
          return novo;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return {
    filtros: { definicoes, valores, ativos: Object.keys(valores).length, definir, limpar },
    pagina,
    definirPagina,
  };
}
