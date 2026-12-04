import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { ErroApi, type Requisicao } from "./cliente";
import { useClienteApi } from "./contexto";

/** Qualquer esquema do `packages/contracts` (Zod) serve: só o `safeParse` é usado. */
export type Esquema<T> = { safeParse(dados: unknown): { success: true; data: T } | { success: false } };

/** Codifica um id para o caminho (os ids são UUIDs opacos; nunca nome, e-mail ou telefone na URL). */
export const seg = (id: string): string => encodeURIComponent(id);

function validar<T>(esquema: Esquema<T>, dados: unknown): T {
  const r = esquema.safeParse(dados);
  if (!r.success) {
    throw new ErroApi({ status: 0, codigo: "RESPOSTA_INVALIDA", mensagem: "Resposta inesperada.", requestId: undefined });
  }
  return r.data;
}

/** Leitura da API validada pelo contrato. */
export function useConsultaApi<T>(chave: QueryKey, requisicao: Requisicao, esquema: Esquema<T>, habilitada = true) {
  const cliente = useClienteApi();
  return useQuery({
    queryKey: chave,
    queryFn: async () => validar(esquema, await cliente.requisitar(requisicao)),
    enabled: habilitada,
  });
}

/**
 * Escrita na API. A resposta é validada pelo contrato (ou ignorada, em 204) e as consultas com os
 * prefixos de `invalidar` são recarregadas.
 */
export function useMutacaoApi<E, T>(
  montar: (entrada: E) => Requisicao,
  esquema: Esquema<T> | null,
  invalidar: readonly QueryKey[],
) {
  const cliente = useClienteApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: E): Promise<T | undefined> => {
      const dados = await cliente.requisitar(montar(entrada));
      return esquema ? validar(esquema, dados) : undefined;
    },
    onSuccess: async () => {
      await Promise.all(invalidar.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}
