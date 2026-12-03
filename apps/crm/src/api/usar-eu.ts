import { useQuery } from "@tanstack/react-query";
import { useClienteApi } from "./contexto";

export const CHAVE_EU = ["eu"] as const;

/** Perfil de quem está logado. Sempre da API: a autoridade do papel é o servidor, nada fica em cache local. */
export function useEu() {
  const cliente = useClienteApi();
  return useQuery({ queryKey: CHAVE_EU, queryFn: () => cliente.buscarEu() });
}
