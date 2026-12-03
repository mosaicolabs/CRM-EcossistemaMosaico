import { TZDate, tz } from "@date-fns/tz";
import { getDate, getDay, getHours, getMinutes, getMonth, getYear } from "date-fns";
import type { DataLocal, DiaSemana, Fuso } from "../dominio/horario.js";

/** Fuso de todo cálculo de horário útil (plan-003, restrições globais). */
export const FUSO_OPERACAO = "America/Sao_Paulo";

/**
 * Adaptador da interface `Fuso` com `date-fns` + `@date-fns/tz` (base de fusos IANA do runtime).
 * Os instantes continuam em UTC; só a leitura e a montagem de datas locais passam pelo fuso.
 */
export class FusoSaoPaulo implements Fuso {
  private readonly no = tz(FUSO_OPERACAO);

  localDe(instante: Date): { data: DataLocal; diaSemana: DiaSemana; minuto: number } {
    const opcoes = { in: this.no };
    return {
      data: { ano: getYear(instante, opcoes), mes: getMonth(instante, opcoes) + 1, dia: getDate(instante, opcoes) },
      diaSemana: getDay(instante, opcoes) as DiaSemana,
      minuto: getHours(instante, opcoes) * 60 + getMinutes(instante, opcoes),
    };
  }

  instanteDe(data: DataLocal, minuto: number): Date {
    // Minuto 1440 (24:00) vira a meia-noite do dia seguinte: o construtor normaliza o estouro.
    const local = new TZDate(data.ano, data.mes - 1, data.dia, Math.floor(minuto / 60), minuto % 60, FUSO_OPERACAO);
    return new Date(local.getTime());
  }
}
