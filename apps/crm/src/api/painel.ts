import { respostaPainelAfiliados, respostaPainelEquipe, respostaPainelFunil, type AgrupamentoFunilApi } from "@mosaico-crm/contracts";
import { useConsultaApi } from "./consultas";
import type { JornadaApi } from "./trabalho";

/**
 * Painel inicial (T1.9). Só agregados; o servidor decide o escopo (CEO, gestor de afiliados,
 * gestor de parceiro com a conta da carteira). Na URL e na consulta só entram datas e ids.
 */
export const CHAVE_PAINEL = ["painel"] as const;

export interface FiltroPainel {
  inicio: string;
  fim: string;
  jornada?: JornadaApi | undefined;
  contaId?: string | undefined;
  campanhaId?: string | undefined;
  nichoId?: string | undefined;
}

function consultaDe(filtro: FiltroPainel, extra: Record<string, string> = {}): Record<string, string> {
  const consulta: Record<string, string> = { ...extra };
  for (const [chave, valor] of Object.entries(filtro)) if (valor) consulta[chave] = valor;
  return consulta;
}

export function usePainelFunil(filtro: FiltroPainel, agrupamento: AgrupamentoFunilApi, habilitada: boolean) {
  const consulta = consultaDe(filtro, { agrupamento });
  return useConsultaApi([...CHAVE_PAINEL, "funil", consulta], { metodo: "GET", caminho: "/painel/funil", consulta }, respostaPainelFunil, habilitada);
}

export function usePainelEquipe(filtro: FiltroPainel, habilitada: boolean) {
  const consulta = consultaDe(filtro);
  return useConsultaApi([...CHAVE_PAINEL, "equipe", consulta], { metodo: "GET", caminho: "/painel/equipe", consulta }, respostaPainelEquipe, habilitada);
}

/** Seção Afiliados (plano 005, Tarefa G): só CEO e gestor de afiliados. Só o período (datas). */
export function usePainelAfiliados(periodo: { inicio: string; fim: string }, habilitada: boolean) {
  const consulta = { inicio: periodo.inicio, fim: periodo.fim };
  return useConsultaApi([...CHAVE_PAINEL, "afiliados", consulta], { metodo: "GET", caminho: "/painel/afiliados", consulta }, respostaPainelAfiliados, habilitada);
}
