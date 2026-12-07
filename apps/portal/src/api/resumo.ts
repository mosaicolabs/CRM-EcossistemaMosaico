import { useQuery } from "@tanstack/react-query";
import {
  respostaFunilPortal,
  respostaLandingsPortal,
  respostaResumoPortal,
  respostaVendasPortal,
  type FunilPortal,
  type ListaVendasPortal,
  type ResumoPortal,
} from "@mosaico-crm/contracts";
import { useClientePortal } from "./contexto";
import { validar } from "./validar";

/** Período e campanha. Só ids e datas locais (YYYY-MM-DD): nada de dado pessoal. */
export type FiltrosPeriodo = {
  inicio: string;
  fim: string;
  campanhaId?: string;
  nichoId?: string;
};

export function usarResumo(filtros: FiltrosPeriodo) {
  const cliente = useClientePortal();
  return useQuery<ResumoPortal>({
    queryKey: ["portal", "resumo", filtros],
    queryFn: () => validar(respostaResumoPortal, cliente.requisitar({ metodo: "GET", caminho: "/resumo", consulta: filtros })),
  });
}

export function usarFunil(filtros: FiltrosPeriodo) {
  const cliente = useClientePortal();
  return useQuery<FunilPortal>({
    queryKey: ["portal", "funil", filtros],
    queryFn: () => validar(respostaFunilPortal, cliente.requisitar({ metodo: "GET", caminho: "/funil", consulta: filtros })),
  });
}

export function usarLandings() {
  const cliente = useClientePortal();
  return useQuery({
    queryKey: ["portal", "landings"],
    queryFn: async () => {
      const lista = await validar(respostaLandingsPortal, cliente.requisitar({ metodo: "GET", caminho: "/landings" }));
      return lista.itens;
    },
  });
}

export type ConsultaVendas = { inicio: string; fim: string; limite: number; deslocamento: number };

export function usarVendas(consulta: ConsultaVendas) {
  const cliente = useClientePortal();
  return useQuery<ListaVendasPortal>({
    queryKey: ["portal", "vendas", consulta],
    queryFn: () => validar(respostaVendasPortal, cliente.requisitar({ metodo: "GET", caminho: "/vendas", consulta })),
  });
}
