import {
  respostaAvaliacao,
  respostaAvaliacaoOuNula,
  respostaCriterio,
  respostaListaContasParceiro,
  respostaListaCriterios,
  respostaListaRegrasNota,
  respostaRegraNota,
  respostaRegraNotaAtiva,
} from "@mosaico-crm/contracts";
import { seg, useConsultaApi, useMutacaoApi } from "./consultas";

/**
 * Chamadas da avaliação de afiliados (plano 005, Tarefa E). Os ids vão no caminho; textos livres
 * (anotações, motivos, observações) só no corpo, nunca na URL. Toda escrita recarrega a avaliação.
 */

export const CHAVE_AFILIADOS = ["afiliados"] as const;

const AVALIACOES = "/afiliados/avaliacoes";

export function useAvaliacao(leadId: string) {
  return useConsultaApi([...CHAVE_AFILIADOS, "avaliacao", leadId], { metodo: "GET", caminho: `${AVALIACOES}/${seg(leadId)}` }, respostaAvaliacaoOuNula);
}

/** Abre a avaliação do lead (idempotente no servidor). */
export function useAbrirAvaliacao() {
  return useMutacaoApi((leadId: string) => ({ metodo: "POST", caminho: AVALIACOES, corpo: { leadId } }), respostaAvaliacao, [CHAVE_AFILIADOS]);
}

export function useMarcarCriterio(leadId: string) {
  return useMutacaoApi(
    ({ criterioId, valor }: { criterioId: string; valor: string }) => ({
      metodo: "PUT",
      caminho: `${AVALIACOES}/${seg(leadId)}/criterios/${seg(criterioId)}`,
      corpo: { valor },
    }),
    respostaAvaliacao,
    [CHAVE_AFILIADOS],
  );
}

/** Nota nova com a regra ativa; a antiga fica no histórico. */
export function useRecalcularNota(leadId: string) {
  return useMutacaoApi(() => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/nota` }), respostaAvaliacao, [CHAVE_AFILIADOS]);
}

export function useRegistrarEntrevista(leadId: string) {
  return useMutacaoApi(
    (corpo: { realizadaEm: string; anotacoes: string }) => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/entrevistas`, corpo }),
    respostaAvaliacao,
    [CHAVE_AFILIADOS],
  );
}

export interface EntradaDecidir {
  decisao: "APROVAR" | "RECUSAR" | "PEDIR_COMPLEMENTO";
  frentes: string[];
  motivo: string | null;
}

export function useDecidir(leadId: string) {
  return useMutacaoApi(
    (corpo: EntradaDecidir) => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/decisao`, corpo }),
    respostaAvaliacao,
    [CHAVE_AFILIADOS],
  );
}

export function useReabrirAvaliacao(leadId: string) {
  return useMutacaoApi(
    (motivo: string) => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/reabrir`, corpo: { motivo } }),
    respostaAvaliacao,
    [CHAVE_AFILIADOS],
  );
}

export function useRetomarAvaliacao(leadId: string) {
  return useMutacaoApi(() => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/retomar`, corpo: {} }), respostaAvaliacao, [CHAVE_AFILIADOS]);
}

/** Liberação manual (só o CEO). A observação vai no corpo e não volta pela API. */
export function useConfirmarLiberacao(leadId: string) {
  return useMutacaoApi(
    (observacao: string | null) => ({ metodo: "POST", caminho: `${AVALIACOES}/${seg(leadId)}/liberacao`, corpo: { observacao } }),
    respostaAvaliacao,
    [CHAVE_AFILIADOS],
  );
}

/** Contas de parceiro para aprovar (quem avalia). A lista não marca nada. */
export function useContasParceiro(habilitada = true) {
  return useConsultaApi([...CHAVE_AFILIADOS, "contas"], { metodo: "GET", caminho: "/afiliados/contas-parceiro" }, respostaListaContasParceiro, habilitada);
}

export function useCriterios() {
  return useConsultaApi(
    [...CHAVE_AFILIADOS, "criterios"],
    { metodo: "GET", caminho: "/afiliados/criterios", consulta: { incluirInativos: "true" } },
    respostaListaCriterios,
  );
}

/** Só os critérios ligados (o bloco Avaliação: critério desligado não entra em avaliação nova). Chave própria. */
export function useCriteriosAtivos() {
  return useConsultaApi(
    [...CHAVE_AFILIADOS, "criterios", "ativos"],
    { metodo: "GET", caminho: "/afiliados/criterios", consulta: { incluirInativos: "false" } },
    respostaListaCriterios,
  );
}

/** Criar manda só o que foi preenchido (a API põe a ordem no fim); alterar manda o `id`. */
export interface EntradaSalvarCriterio {
  id?: string;
  nome?: string;
  descricao?: string | null;
  ordem?: number;
  ativo?: boolean;
}

export function useSalvarCriterio() {
  return useMutacaoApi(
    ({ id, ...corpo }: EntradaSalvarCriterio) =>
      id
        ? { metodo: "PUT", caminho: `/afiliados/criterios/${seg(id)}`, corpo }
        : { metodo: "POST", caminho: "/afiliados/criterios", corpo },
    respostaCriterio,
    [CHAVE_AFILIADOS],
  );
}

export function useDesativarCriterio() {
  return useMutacaoApi((id: string) => ({ metodo: "POST", caminho: `/afiliados/criterios/${seg(id)}/desativar` }), respostaCriterio, [CHAVE_AFILIADOS]);
}

export function useRegraNotaAtiva() {
  return useConsultaApi([...CHAVE_AFILIADOS, "regra-ativa"], { metodo: "GET", caminho: "/afiliados/regras-nota/ativa" }, respostaRegraNotaAtiva);
}

export function useHistoricoRegrasNota() {
  return useConsultaApi([...CHAVE_AFILIADOS, "regras"], { metodo: "GET", caminho: "/afiliados/regras-nota" }, respostaListaRegrasNota);
}

export interface EntradaPublicarRegra {
  pesos: Record<string, Record<string, number>>;
  bonusMorno: number;
}

export function usePublicarRegraNota() {
  return useMutacaoApi(
    (corpo: EntradaPublicarRegra) => ({ metodo: "POST", caminho: "/afiliados/regras-nota", corpo }),
    respostaRegraNota,
    [CHAVE_AFILIADOS],
  );
}
