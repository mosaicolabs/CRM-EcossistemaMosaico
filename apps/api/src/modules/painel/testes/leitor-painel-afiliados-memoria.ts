import type { LeitorPainelAfiliados, ResumoAfiliadosLido } from "../casos-de-uso/afiliados.js";
import type { PeriodosDoPainel } from "../dominio/periodo.js";

const VAZIO: ResumoAfiliadosLido = {
  cadastros: 0,
  emAvaliacao: 0,
  semAvaliacao: 0,
  aprovados: 0,
  recusados: 0,
  liberados: 0,
  tempoMedioAvaliacaoHoras: null,
  mornos: 0,
  frios: 0,
};

/** Leitor falso do painel de afiliados: devolve o resumo preparado e guarda as consultas. */
export class LeitorPainelAfiliadosEmMemoria implements LeitorPainelAfiliados {
  resumoPreparado: ResumoAfiliadosLido = VAZIO;
  readonly consultas: Array<{ periodos: PeriodosDoPainel }> = [];

  async resumo(c: { periodos: PeriodosDoPainel }): Promise<ResumoAfiliadosLido> {
    this.consultas.push(c);
    return this.resumoPreparado;
  }
}
