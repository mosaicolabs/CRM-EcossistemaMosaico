import { KPIS_PAINEL_AFILIADOS, type RespostaPainelAfiliados } from "@mosaico-crm/contracts";
import { ok, type Resultado } from "@mosaico-crm/kernel";
import { resolverAcessoAfiliados, type AtorPainel } from "../dominio/escopo.js";
import { resolverPeriodos, type PeriodosDoPainel } from "../dominio/periodo.js";

/** Contagens e média lidas da visão `painel.afiliados` para o período (sem nome, contato ou texto). */
export interface ResumoAfiliadosLido {
  cadastros: number;
  emAvaliacao: number;
  semAvaliacao: number;
  aprovados: number;
  recusados: number;
  liberados: number;
  tempoMedioAvaliacaoHoras: number | null;
  mornos: number;
  frios: number;
}

/** Porta de leitura: o adaptador lê SÓ `painel.afiliados` (R6). Só AFILIADO, nunca outra jornada. */
export interface LeitorPainelAfiliados {
  resumo(c: { periodos: PeriodosDoPainel }): Promise<ResumoAfiliadosLido>;
}

export interface DependenciasPainelAfiliados {
  leitor: LeitorPainelAfiliados;
}

/**
 * Painel de afiliados (plano 005, Tarefa G). Os números são do período de recebimento do cadastro
 * e dizem o estado de hoje de cada cadastro. Só CEO e gestor de afiliados; nada soma outras jornadas.
 */
export class PainelAfiliados {
  constructor(private readonly deps: DependenciasPainelAfiliados) {}

  async resumo(ator: AtorPainel, pedido: { inicio: string; fim: string }): Promise<Resultado<RespostaPainelAfiliados>> {
    const permissao = resolverAcessoAfiliados(ator);
    if (!permissao.ok) return permissao;
    const periodos = resolverPeriodos(pedido.inicio, pedido.fim);
    if (!periodos.ok) return periodos;
    const lido = await this.deps.leitor.resumo({ periodos: periodos.valor });
    return ok({
      periodo: periodos.valor.atual,
      ...lido,
      definicoes: KPIS_PAINEL_AFILIADOS,
    });
  }
}
