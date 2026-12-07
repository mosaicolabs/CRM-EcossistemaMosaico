/** Datas sempre no fuso da operação (America/Sao_Paulo), como o horário útil do servidor. */
export const FUSO = "America/Sao_Paulo";

const dataHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dataHora.format(d);
}

/**
 * Converte o valor de um `<input type="datetime-local">` (hora de Brasília, sem fuso) para ISO 8601
 * com o deslocamento `-03:00`, que o contrato exige. O Brasil não tem horário de verão desde 2019.
 */
export function localParaIso(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  return `${valor}:00-03:00`;
}

const INTEIRO = new Intl.NumberFormat("pt-BR");

/** Contagem no formato pt-BR ("1.250"). Só para inteiros; o separador de milhar vem do Intl. */
export function formatarNumero(valor: number): string {
  return Number.isFinite(valor) ? INTEIRO.format(valor) : "—";
}

const RELATIVO = new Intl.RelativeTimeFormat("pt-BR", { numeric: "always" });
const UNIDADES: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];
/** Abaixo de um minuto a tela diz "agora" (nunca "há 0 segundos"). */
const LIMIAR_AGORA_SEGUNDOS = 60;

/** "há 3 horas", "em 10 minutos", "agora": o tempo desde um instante ISO, em pt-BR. Trunca (nunca arredonda para cima). Sem dado: traço. */
export function tempoRelativo(iso: string | null | undefined, agora: number = Date.now()): string {
  if (!iso) return "—";
  const instante = new Date(iso).getTime();
  if (Number.isNaN(instante)) return "—";
  const segundos = (instante - agora) / 1000;
  if (Math.abs(segundos) < LIMIAR_AGORA_SEGUNDOS) return "agora";
  for (const [unidade, tamanho] of UNIDADES) {
    if (Math.abs(segundos) >= tamanho) return RELATIVO.format(Math.trunc(segundos / tamanho), unidade);
  }
  return "agora";
}
