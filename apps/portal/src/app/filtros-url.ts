import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { lerFiltros, paraParametros, periodoDeDias, type FiltrosPortal } from "./filtros";

/** Filtros da URL (`periodo`, `campanhaId`, `pagina`) e o período de datas locais que eles pedem. */
export function usarFiltrosDaUrl() {
  const [params, definirParams] = useSearchParams();
  const filtros = useMemo(() => lerFiltros(params), [params]);
  const periodo = useMemo(() => periodoDeDias(filtros.dias), [filtros.dias]);
  const alterar = useCallback(
    (mudanca: Partial<FiltrosPortal>) => definirParams(paraParametros({ ...filtros, ...mudanca })),
    [filtros, definirParams],
  );
  return { filtros, periodo, alterar };
}
