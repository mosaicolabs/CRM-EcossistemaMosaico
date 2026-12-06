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
