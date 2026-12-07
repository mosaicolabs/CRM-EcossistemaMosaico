import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  respostaLeadPortalDetalhe,
  respostaListaLeadsPortal,
  respostaMoverEtapaPortal,
  respostaRegistrarVendaPortal,
  type LeadPortalDetalhe,
  type ListaLeadsPortal,
  type RespostaMoverEtapaPortal,
  type RespostaRegistrarVendaPortal,
} from "@mosaico-crm/contracts";
import type { FiltrosPeriodo } from "./resumo";
import { useClientePortal } from "./contexto";
import { validar } from "./validar";

export type ConsultaLeads = FiltrosPeriodo & { limite: number; deslocamento: number };

export function usarListaLeads(consulta: ConsultaLeads) {
  const cliente = useClientePortal();
  return useQuery<ListaLeadsPortal>({
    queryKey: ["portal", "leads", consulta],
    queryFn: () => validar(respostaListaLeadsPortal, cliente.requisitar({ metodo: "GET", caminho: "/leads", consulta })),
  });
}

export function usarLead(leadId: string) {
  const cliente = useClientePortal();
  return useQuery<LeadPortalDetalhe>({
    queryKey: ["portal", "lead", leadId],
    queryFn: () => validar(respostaLeadPortalDetalhe, cliente.requisitar({ metodo: "GET", caminho: `/leads/${leadId}` })),
  });
}

/** Depois de mover ou vender, a lista, o detalhe e os números do portal saem de novo da API. */
function atualizarDepoisDeAcao(queryClient: QueryClient): Promise<unknown> {
  return Promise.all(
    ["lead", "leads", "resumo", "funil", "vendas"].map((chave) => queryClient.invalidateQueries({ queryKey: ["portal", chave] })),
  );
}

export interface CorpoMoverEtapa {
  etapaId: string;
  motivoPerda?: string;
}

export function usarMoverEtapa(leadId: string) {
  const cliente = useClientePortal();
  const queryClient = useQueryClient();
  return useMutation<RespostaMoverEtapaPortal, unknown, CorpoMoverEtapa>({
    mutationFn: (corpo) =>
      validar(respostaMoverEtapaPortal, cliente.requisitar({ metodo: "POST", caminho: `/leads/${leadId}/etapa`, corpo })),
    onSuccess: () => atualizarDepoisDeAcao(queryClient),
  });
}

export interface CorpoRegistrarVenda {
  etapaGanhoId: string;
  valorCentavos: number;
}

export function usarRegistrarVenda(leadId: string) {
  const cliente = useClientePortal();
  const queryClient = useQueryClient();
  return useMutation<RespostaRegistrarVendaPortal, unknown, CorpoRegistrarVenda>({
    mutationFn: (corpo) =>
      validar(respostaRegistrarVendaPortal, cliente.requisitar({ metodo: "POST", caminho: `/leads/${leadId}/venda`, corpo })),
    onSuccess: () => atualizarDepoisDeAcao(queryClient),
  });
}
