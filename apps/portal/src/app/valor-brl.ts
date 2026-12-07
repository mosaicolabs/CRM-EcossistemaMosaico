/**
 * Valor digitado em reais (pt-BR) para centavos inteiros: "1.234,56" → 123456. Ponto é separador de
 * milhar e vírgula é o decimal; "12.5" é recusado (ambíguo no Brasil). Zero ou negativo não passa.
 */
export type ResultadoValorBrl = { ok: true; centavos: number } | { ok: false; motivo: "vazio" | "formato" | "zero" };

export function lerValorBrl(texto: string): ResultadoValorBrl {
  const limpo = texto.replace(/^\s*R\$\s*/i, "").replace(/\s+/g, "");
  if (limpo === "") return { ok: false, motivo: "vazio" };
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!m) return { ok: false, motivo: "formato" };
  const inteiro = Number((m[1] ?? "").replace(/\./g, ""));
  const decimal = m[2] === undefined ? 0 : Number(m[2].padEnd(2, "0"));
  const centavos = inteiro * 100 + decimal;
  if (!Number.isSafeInteger(centavos)) return { ok: false, motivo: "formato" };
  if (centavos <= 0) return { ok: false, motivo: "zero" };
  return { ok: true, centavos };
}
