import { useQuery } from "@tanstack/react-query";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { useClientePortal } from "./contexto";

export const CHAVE_SESSAO_PORTAL = ["portal", "sessao"] as const;

/** Conta e nível do parceiro, lidos da API a cada carregamento. Nada vem do token nem do navegador. */
export function usarSessaoPortal() {
  const cliente = useClientePortal();
  return useQuery<RespostaSessaoPortal>({
    queryKey: CHAVE_SESSAO_PORTAL,
    queryFn: () => cliente.buscarSessao(),
  });
}
