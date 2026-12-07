import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  respostaAvisoPortalNivel1,
  respostaAvisoPortalNivel23,
  respostaListaAvisosPortalNivel1,
  respostaListaAvisosPortalNivel23,
  type RespostaSessaoPortal,
} from "@mosaico-crm/contracts";
import { useClientePortal } from "./contexto";
import { validar } from "./validar";

/** Sem WebSocket no portal: a lista de avisos é consultada a cada 60 s enquanto a tela está aberta. */
export const INTERVALO_AVISOS_MS = 60_000;

type Nivel = RespostaSessaoPortal["nivel"];

/**
 * Avisos da conta. O esquema depende do nível: no nível 1 a API nem manda `leadId`, e a validação
 * recusa qualquer campo a mais (então o dado pessoal não chega nem à tela).
 */
export function usarAvisos(nivel: Nivel) {
  const cliente = useClientePortal();
  const esquema = nivel === "1_AGREGADO" ? respostaListaAvisosPortalNivel1 : respostaListaAvisosPortalNivel23;
  return useQuery({
    queryKey: ["portal", "avisos", nivel],
    queryFn: () => validar(esquema, cliente.requisitar({ metodo: "GET", caminho: "/avisos", consulta: { limite: 20, deslocamento: 0 } })),
    refetchInterval: INTERVALO_AVISOS_MS,
  });
}

export function usarMarcarAvisoLido(nivel: Nivel) {
  const cliente = useClientePortal();
  const queryClient = useQueryClient();
  const esquema = nivel === "1_AGREGADO" ? respostaAvisoPortalNivel1 : respostaAvisoPortalNivel23;
  return useMutation({
    mutationFn: (avisoId: string) =>
      validar(esquema, cliente.requisitar({ metodo: "POST", caminho: `/avisos/${avisoId}/lido` })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["portal", "avisos"] }),
  });
}
