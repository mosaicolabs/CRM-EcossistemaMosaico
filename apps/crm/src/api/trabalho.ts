import {
  respostaAtendente,
  respostaConclusaoTarefa,
  respostaEntregarLead,
  respostaFichaLead,
  respostaFunil,
  respostaLinhaDoTempo,
  respostaListaAvisos,
  respostaLeadEtapa,
  respostaListaLeads,
  respostaAviso,
  respostaMinhasTarefas,
  respostaMoverEtapa,
  respostaNota,
  respostaRotulosDaFila,
  type JORNADAS_API,
} from "@mosaico-crm/contracts";
import { seg, useConsultaApi, useMutacaoApi } from "./consultas";

/**
 * Chamadas das telas de operação (T1.7). Tudo é filtrado no servidor pela visibilidade de quem
 * chama; na URL só entram ids e valores fixos (nunca nome, telefone ou e-mail).
 */

export const CHAVE_LEADS = ["atendimento", "leads"] as const;
export const CHAVE_TAREFAS = ["atendimento", "tarefas"] as const;
export const CHAVE_AVISOS = ["notificacoes", "avisos"] as const;
export const CHAVE_ATENDENTE = ["atendimento", "atendentes"] as const;

const LEADS = "/atendimento/leads";

/** Filtros da fila (os do plano mestre). Os booleanos vão como texto `true`/`false`, como a API exige. */
export interface FiltroFila {
  jornada?: JornadaApi | undefined;
  contaId?: string | undefined;
  campanhaId?: string | undefined;
  nichoId?: string | undefined;
  etapaId?: string | undefined;
  responsavelId?: string | undefined;
  prazoEstourado?: boolean | undefined;
  morno?: boolean | undefined;
  naReserva?: boolean | undefined;
}

export type JornadaApi = (typeof JORNADAS_API)[number];

export const LIMITE_FILA = 20;

export function useLeads(filtro: FiltroFila, deslocamento: number, limite: number = LIMITE_FILA) {
  const consulta: Record<string, string | number> = { limite, deslocamento };
  for (const [chave, valor] of Object.entries(filtro)) {
    if (valor === undefined || valor === "") continue;
    consulta[chave] = typeof valor === "boolean" ? String(valor) : valor;
  }
  return useConsultaApi([...CHAVE_LEADS, "lista", consulta], { metodo: "GET", caminho: LEADS, consulta }, respostaListaLeads);
}

export function useFichaLead(id: string) {
  return useConsultaApi([...CHAVE_LEADS, "ficha", id], { metodo: "GET", caminho: `${LEADS}/${seg(id)}` }, respostaFichaLead);
}

export function useLinhaDoTempo(id: string) {
  return useConsultaApi([...CHAVE_LEADS, "linha", id], { metodo: "GET", caminho: `${LEADS}/${seg(id)}/linha-do-tempo` }, respostaLinhaDoTempo);
}

/**
 * Nomes de conta, campanha, nicho e etapa que quem chama pode filtrar, já recortados pela
 * visibilidade no servidor. Fica sob a chave das listas: um aviso novo também os recarrega.
 */
export function useRotulosDaFila() {
  return useConsultaApi([...CHAVE_LEADS, "lista", "rotulos"], { metodo: "GET", caminho: "/atendimento/rotulos-da-fila" }, respostaRotulosDaFila);
}

/** Funil do lead com as etapas (para mover a etapa): mesma visibilidade da ficha. */
export function useFunilDoLead(id: string) {
  return useConsultaApi([...CHAVE_LEADS, "funil", id], { metodo: "GET", caminho: `${LEADS}/${seg(id)}/funil` }, respostaFunil);
}

/** Mover qualquer lead de etapa (o arrastar do quadro): o id vai na entrada, não no hook. */
export function useMoverLeadDoQuadro() {
  return useMutacaoApi(
    ({ leadId, etapaId }: { leadId: string; etapaId: string }) => ({ metodo: "POST", caminho: `${LEADS}/${seg(leadId)}/etapa`, corpo: { etapaId } }),
    respostaMoverEtapa,
    [CHAVE_LEADS, CHAVE_TAREFAS],
  );
}

/** Ações no lead; todas recarregam a fila, a ficha, a linha do tempo e as tarefas. */
export function useAcoesLead(id: string) {
  const invalidar = [CHAVE_LEADS, CHAVE_TAREFAS];
  return {
    moverEtapa: useMutacaoApi(
      (corpo: unknown) => ({ metodo: "POST", caminho: `${LEADS}/${seg(id)}/etapa`, corpo }),
      respostaMoverEtapa,
      invalidar,
    ),
    adicionarNota: useMutacaoApi((texto: string) => ({ metodo: "POST", caminho: `${LEADS}/${seg(id)}/notas`, corpo: { texto } }), respostaNota, invalidar),
    /** Entrega ao parceiro (plano 006, Tarefa C): corpo `{ acompanharEm }`. */
    entregar: useMutacaoApi((corpo: unknown) => ({ metodo: "POST", caminho: `${LEADS}/${seg(id)}/entregar`, corpo }), respostaEntregarLead, invalidar),
    /** Correção da etapa pelo gestor, com motivo (plano 006, D10). */
    corrigirEtapa: useMutacaoApi((corpo: unknown) => ({ metodo: "POST", caminho: `${LEADS}/${seg(id)}/corrigir-etapa`, corpo }), respostaLeadEtapa, invalidar),
    concluirTarefa: useMutacaoApi(
      ({ tarefaId, corpo }: { tarefaId: string; corpo: unknown }) => ({
        metodo: "POST",
        caminho: `/atendimento/tarefas/${seg(tarefaId)}/concluir`,
        corpo,
      }),
      respostaConclusaoTarefa,
      invalidar,
    ),
  };
}

export function useMinhasTarefas(deslocamento: number) {
  const consulta = { limite: LIMITE_FILA, deslocamento };
  return useConsultaApi([...CHAVE_TAREFAS, "minhas", consulta], { metodo: "GET", caminho: "/atendimento/tarefas/minhas-do-dia", consulta }, respostaMinhasTarefas);
}

/** Disponibilidade e horário de trabalho de quem está logado. */
export function useMeuAtendimento() {
  const chave = [...CHAVE_ATENDENTE, "eu"];
  return {
    consulta: useConsultaApi(chave, { metodo: "GET", caminho: "/atendimento/eu" }, respostaAtendente),
    alterarDisponibilidade: useMutacaoApi(
      (disponivel: boolean) => ({ metodo: "PUT", caminho: "/atendimento/eu/disponibilidade", corpo: { disponivel } }),
      respostaAtendente,
      [chave],
    ),
  };
}

/** Horário de trabalho de um atendente (só o CEO configura). */
export function useAtendente(usuarioId: string) {
  const chave = [...CHAVE_ATENDENTE, usuarioId];
  const caminho = `/atendimento/atendentes/${seg(usuarioId)}`;
  return {
    consulta: useConsultaApi(chave, { metodo: "GET", caminho }, respostaAtendente),
    definirHorario: useMutacaoApi((corpo: unknown) => ({ metodo: "PUT", caminho: `${caminho}/horario`, corpo }), respostaAtendente, [CHAVE_ATENDENTE]),
  };
}

export const LIMITE_AVISOS = 10;

/** Os avisos de quem chama (o mais novo primeiro) e o contador de não lidos. */
export function useAvisos() {
  const consulta = { limite: LIMITE_AVISOS, deslocamento: 0 };
  return useConsultaApi([...CHAVE_AVISOS, consulta], { metodo: "GET", caminho: "/notificacoes/avisos", consulta }, respostaListaAvisos);
}

export function useMarcarAvisoLido() {
  return useMutacaoApi((id: string) => ({ metodo: "POST", caminho: `/notificacoes/avisos/${seg(id)}/lido` }), respostaAviso, [CHAVE_AVISOS]);
}
