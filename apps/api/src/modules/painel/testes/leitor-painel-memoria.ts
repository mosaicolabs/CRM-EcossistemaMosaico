import type { ConsultaEquipe, ConsultaFunil, EquipeAtendenteLida, EquipeJornadaLida, LeitorPainel, LinhaFunilLida } from "../casos-de-uso/portas.js";

/** Leitor falso: devolve o que o teste preparou e guarda as consultas (para conferir o escopo). */
export class LeitorPainelEmMemoria implements LeitorPainel {
  linhasFunil: LinhaFunilLida[] = [];
  equipeJornada: EquipeJornadaLida[] = [];
  equipeAtendente: EquipeAtendenteLida[] = [];
  readonly consultasFunil: ConsultaFunil[] = [];
  readonly consultasEquipe: ConsultaEquipe[] = [];

  async funil(c: ConsultaFunil): Promise<LinhaFunilLida[]> {
    this.consultasFunil.push(c);
    return this.linhasFunil;
  }

  async equipe(c: ConsultaEquipe): Promise<{ porJornada: EquipeJornadaLida[]; porAtendente: EquipeAtendenteLida[] }> {
    this.consultasEquipe.push(c);
    return { porJornada: this.equipeJornada, porAtendente: this.equipeAtendente };
  }
}
