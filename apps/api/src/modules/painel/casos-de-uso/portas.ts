import type { Id, Relogio } from "@mosaico-crm/kernel";
import type { EscopoPainel, FiltrosPainel, JornadaPainel } from "../dominio/escopo.js";
import type { ContagensFunil } from "../dominio/numeros.js";
import type { PeriodosDoPainel } from "../dominio/periodo.js";

export type AgrupamentoFunil = "jornada" | "conta" | "campanha" | "nicho";

export interface ConsultaFunil {
  escopo: EscopoPainel;
  filtros: FiltrosPainel;
  periodos: PeriodosDoPainel;
  agrupamento: AgrupamentoFunil;
}

export interface LinhaFunilLida {
  jornada: JornadaPainel;
  chaveId: string | null;
  chaveNome: string | null;
  atual: ContagensFunil;
  anterior: ContagensFunil;
}

export interface ConsultaEquipe {
  escopo: EscopoPainel;
  filtros: FiltrosPainel;
  periodos: PeriodosDoPainel;
  /** Instante dos números "agora" (leads parados, tarefas atrasadas). */
  agora: Date;
}

export interface EquipeJornadaLida {
  jornada: JornadaPainel;
  medianaMinutosUteis: number | null;
  medidos: number;
  aguardando: number;
  semHorario: number;
  leadsParados: number;
  tarefasAtrasadas: number;
}

export interface EquipeAtendenteLida {
  jornada: JornadaPainel;
  responsavelId: Id | null;
  responsavelNome: string | null;
  entradas: number;
  ganhos: number;
  perdidos: number;
  medianaMinutosUteis: number | null;
  /** Leads do período com tempo útil medido (o n da mediana). */
  medidos: number;
  leadsParados: number;
  tarefasAtrasadas: number;
}

/**
 * Porta de leitura do painel. O adaptador lê SÓ as visões do schema `painel` (R6): nunca as
 * tabelas de outro módulo, nem os casos de uso deles. O escopo já vem resolvido e é aplicado
 * na consulta (filtro no servidor).
 */
export interface LeitorPainel {
  funil(c: ConsultaFunil): Promise<LinhaFunilLida[]>;
  equipe(c: ConsultaEquipe): Promise<{ porJornada: EquipeJornadaLida[]; porAtendente: EquipeAtendenteLida[] }>;
}

export interface DependenciasPainel {
  leitor: LeitorPainel;
  relogio: Relogio;
}
