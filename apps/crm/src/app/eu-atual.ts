import { useOutletContext } from "react-router";
import type { RespostaEu } from "@mosaico-crm/contracts";

/** Perfil de quem está logado, carregado da API pela Casca e repassado às páginas. */
export function useEuAtual(): RespostaEu {
  return useOutletContext<RespostaEu>();
}
