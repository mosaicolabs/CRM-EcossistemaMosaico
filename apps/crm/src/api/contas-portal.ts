import { respostaContaPortal, respostaListaContasPortal } from "@mosaico-crm/contracts";
import { seg, useConsultaApi, useMutacaoApi } from "./consultas";

/**
 * Contas de portal (plano 006, Tarefa E). Só o CEO (`portal.gerenciar`) lê e gerencia; a API devolve
 * o e-mail já mascarado. A lista só é pedida quando `habilitada` (a tela decide).
 */
export const CHAVE_CONTAS_PORTAL = ["catalogo", "contas-portal"] as const;

export function useContasPortal(habilitada: boolean) {
  return useConsultaApi([...CHAVE_CONTAS_PORTAL], { metodo: "GET", caminho: "/contas-portal" }, respostaListaContasPortal, habilitada);
}

export function useAcoesContaPortal() {
  return {
    convidar: useMutacaoApi(
      ({ contaId, email }: { contaId: string; email: string }) => ({ metodo: "POST", caminho: "/contas-portal", corpo: { contaId, email } }),
      respostaContaPortal,
      [CHAVE_CONTAS_PORTAL],
    ),
    liberar: useMutacaoApi((contaId: string) => ({ metodo: "POST", caminho: `/contas-portal/${seg(contaId)}/liberar` }), respostaContaPortal, [
      CHAVE_CONTAS_PORTAL,
    ]),
    bloquear: useMutacaoApi((contaId: string) => ({ metodo: "POST", caminho: `/contas-portal/${seg(contaId)}/bloquear` }), respostaContaPortal, [
      CHAVE_CONTAS_PORTAL,
    ]),
  };
}
