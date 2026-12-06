import { falha, ok, type Resultado } from "@mosaico-crm/kernel";

/** 0 = domingo … 6 = sábado (mesma convenção do `Date.getDay`). */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Um intervalo de uma grade semanal, em minutos do dia LOCAL (fuso America/Sao_Paulo):
 * `inicio` incluído, `fim` excluído. `fim` pode ser 1440 (meia-noite do dia seguinte).
 * Intervalos de dias vizinhos que se encostam na meia-noite formam um expediente contínuo.
 */
export interface IntervaloSemanal {
  dia: DiaSemana;
  inicio: number;
  fim: number;
}

/** Data de calendário local (mês de 1 a 12). */
export interface DataLocal {
  ano: number;
  mes: number;
  dia: number;
}

/**
 * Conversão entre instantes (UTC) e o calendário local. O domínio não conhece biblioteca de fuso:
 * o adaptador (`FusoSaoPaulo`) implementa esta interface.
 */
export interface Fuso {
  /** Data, dia da semana e minuto do dia locais do instante. */
  localDe(instante: Date): { data: DataLocal; diaSemana: DiaSemana; minuto: number };
  /** Instante correspondente a `minuto` (0 a 1440) da data local. */
  instanteDe(data: DataLocal, minuto: number): Date;
}

const MINUTOS_NO_DIA = 24 * 60;
/** No máximo 4 intervalos por dia em média: o bastante para turnos com pausas. */
export const LIMITE_INTERVALOS = 28;
const MS_POR_MINUTO = 60_000;

function ehInteiroEntre(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/**
 * Valida e ordena uma grade semanal. Precisa ter ao menos um intervalo (D4: sem grade não há
 * horário configurado), no máximo `LIMITE_INTERVALOS`, sem sobreposição no mesmo dia.
 */
export function validarGrade(intervalos: readonly IntervaloSemanal[]): Resultado<IntervaloSemanal[]> {
  const invalida = falha("VALIDACAO", "Horário inválido.", { campo: "intervalos" });
  if (!Array.isArray(intervalos) || intervalos.length === 0 || intervalos.length > LIMITE_INTERVALOS) {
    return invalida;
  }
  for (const i of intervalos) {
    if (
      typeof i !== "object" ||
      i === null ||
      !ehInteiroEntre(i.dia, 0, 6) ||
      !ehInteiroEntre(i.inicio, 0, MINUTOS_NO_DIA - 1) ||
      !ehInteiroEntre(i.fim, 1, MINUTOS_NO_DIA) ||
      i.inicio >= i.fim
    ) {
      return invalida;
    }
  }
  const ordenada = intervalos
    .map((i) => ({ dia: i.dia, inicio: i.inicio, fim: i.fim }))
    .sort((a, b) => a.dia - b.dia || a.inicio - b.inicio);
  for (let k = 1; k < ordenada.length; k++) {
    const antes = ordenada[k - 1]!;
    const agora = ordenada[k]!;
    if (antes.dia === agora.dia && agora.inicio < antes.fim) return invalida;
  }
  return ok(ordenada);
}

/** O instante cai dentro de algum intervalo da grade (no fuso informado)? */
export function dentroDaGrade(grade: readonly IntervaloSemanal[], instante: Date, fuso: Fuso): boolean {
  const local = fuso.localDe(instante);
  return grade.some((i) => i.dia === local.diaSemana && i.inicio <= local.minuto && local.minuto < i.fim);
}

function somarDias(data: DataLocal, dias: number): DataLocal {
  const d = new Date(Date.UTC(data.ano, data.mes - 1, data.dia + dias));
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

function diaSemanaDe(data: DataLocal): DiaSemana {
  return new Date(Date.UTC(data.ano, data.mes - 1, data.dia)).getUTCDay() as DiaSemana;
}

/**
 * Soma `minutos` minutos ÚTEIS (só dentro da grade) a partir de `inicio`. Fora da grade, a contagem
 * começa no próximo intervalo. Devolve `null` se a grade está vazia. Feriados não entram (fora do
 * escopo da Fase 1: não há calendário aprovado).
 */
export function somarPrazoUtilNaGrade(
  grade: readonly IntervaloSemanal[],
  inicio: Date,
  minutos: number,
  fuso: Fuso,
): Date | null {
  const minutosPorSemana = grade.reduce((t, i) => t + (i.fim - i.inicio), 0);
  if (minutosPorSemana <= 0 || !(minutos >= 0)) return null;
  // Limite de dias percorridos: as semanas necessárias mais uma de folga (o cálculo sempre termina).
  const limiteDias = 7 * (Math.ceil(minutos / minutosPorSemana) + 2);

  const ordenada = [...grade].sort((a, b) => a.dia - b.dia || a.inicio - b.inicio);
  let restanteMs = minutos * MS_POR_MINUTO;
  let cursor = inicio.getTime();
  let data = fuso.localDe(inicio).data;
  for (let n = 0; n <= limiteDias; n++) {
    const dia = diaSemanaDe(data);
    for (const intervalo of ordenada) {
      if (intervalo.dia !== dia) continue;
      const fim = fuso.instanteDe(data, intervalo.fim).getTime();
      if (fim <= cursor) continue;
      const efetivo = Math.max(fuso.instanteDe(data, intervalo.inicio).getTime(), cursor);
      const disponivel = fim - efetivo;
      if (restanteMs <= disponivel) return new Date(efetivo + restanteMs);
      restanteMs -= disponivel;
      cursor = fim;
    }
    data = somarDias(data, 1);
  }
  return null;
}

/** O próprio instante, se estiver dentro da grade; senão, o início do próximo intervalo. */
export function proximoInstanteUtilNaGrade(
  grade: readonly IntervaloSemanal[],
  instante: Date,
  fuso: Fuso,
): Date | null {
  return somarPrazoUtilNaGrade(grade, instante, 0, fuso);
}
