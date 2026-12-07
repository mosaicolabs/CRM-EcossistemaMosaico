/** Formatação pt-BR das telas do portal. Sem dado nem valor vazio: número sem dado mostra traço. */
const TRACO = "—";
const numero = new Intl.NumberFormat("pt-BR");
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percentual = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatarNumero(valor: number): string {
  return numero.format(valor);
}

export function formatarBrl(centavos: number): string {
  return moeda.format(centavos / 100);
}

export function formatarPercentual(valor: number | null): string {
  return valor === null ? TRACO : percentual.format(valor);
}

export function formatarDataHora(iso: string): string {
  return dataHora.format(new Date(iso));
}
