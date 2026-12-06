import { falha, ok, type Resultado } from "@mosaico-crm/kernel";

/** Período fechado de datas de calendário locais (America/Sao_Paulo), `AAAA-MM-DD`. */
export interface Periodo {
  inicio: string;
  fim: string;
}

export interface PeriodosDoPainel {
  atual: Periodo;
  /** Mesmo número de dias, imediatamente antes do atual. */
  anterior: Periodo;
}

/** Um ano: o bastante para a comparação sem varrer a base inteira. */
export const LIMITE_DIAS_PERIODO = 366;
const MS_POR_DIA = 86_400_000;
const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Dia (UTC à meia-noite) da data de calendário, ou `null` se a data não existe. */
function diaDe(data: string): number | null {
  const m = FORMATO.exec(data);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(ano, mes - 1, dia);
  const d = new Date(t);
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return t;
}

const formatar = (t: number): string => new Date(t).toISOString().slice(0, 10);

/**
 * Valida o período pedido e calcula o anterior (mesmo tamanho, logo antes). Só calendário: a
 * conversão para instantes no fuso de São Paulo acontece na consulta.
 */
export function resolverPeriodos(inicio: string, fim: string): Resultado<PeriodosDoPainel> {
  const i = diaDe(inicio);
  const f = diaDe(fim);
  if (i === null) return falha("VALIDACAO", "Data inicial inválida.", { campo: "inicio" });
  if (f === null) return falha("VALIDACAO", "Data final inválida.", { campo: "fim" });
  if (f < i) return falha("VALIDACAO", "A data final vem antes da inicial.", { campo: "fim" });
  const dias = (f - i) / MS_POR_DIA + 1;
  if (dias > LIMITE_DIAS_PERIODO) {
    return falha("VALIDACAO", `O período vai até ${LIMITE_DIAS_PERIODO} dias.`, { campo: "fim" });
  }
  return ok({
    atual: { inicio, fim },
    anterior: { inicio: formatar(i - dias * MS_POR_DIA), fim: formatar(i - MS_POR_DIA) },
  });
}
