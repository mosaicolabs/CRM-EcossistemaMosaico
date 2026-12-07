/**
 * Filtros do portal na query da URL. Só entram ids (uuid), dias fixos e número de página: nome, telefone
 * e e-mail do lead nunca viram parâmetro. Valor fora do esperado cai no padrão, sem erro.
 */
export const DIAS_PERIODO = [7, 30, 90] as const;
export type DiasPeriodo = (typeof DIAS_PERIODO)[number];
export const DIAS_PADRAO: DiasPeriodo = 30;
export const TAMANHO_PAGINA = 20;
/** Dia de referência do período: o fuso do negócio, não o do navegador. */
export const FUSO_NEGOCIO = "America/Sao_Paulo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FiltrosPortal {
  dias: DiasPeriodo;
  campanhaId?: string;
  nichoId?: string;
  pagina: number;
}

/** Lê só as chaves conhecidas. Desconhecida ou inválida: padrão (ou ausente). */
export function lerFiltros(params: URLSearchParams): FiltrosPortal {
  const dias = Number(params.get("periodo"));
  const pagina = Number(params.get("pagina"));
  const campanha = params.get("campanhaId") ?? "";
  const nicho = params.get("nichoId") ?? "";
  const filtros: FiltrosPortal = {
    dias: (DIAS_PERIODO as readonly number[]).includes(dias) ? (dias as DiasPeriodo) : DIAS_PADRAO,
    pagina: Number.isInteger(pagina) && pagina >= 1 && pagina <= 1_000_000 ? pagina : 1,
  };
  if (UUID.test(campanha)) filtros.campanhaId = campanha;
  if (UUID.test(nicho)) filtros.nichoId = nicho;
  return filtros;
}

/** Monta a query da URL a partir dos filtros (mantém só o que o portal entende). */
export function paraParametros(filtros: FiltrosPortal): URLSearchParams {
  const params = new URLSearchParams();
  params.set("periodo", String(filtros.dias));
  if (filtros.campanhaId) params.set("campanhaId", filtros.campanhaId);
  if (filtros.nichoId) params.set("nichoId", filtros.nichoId);
  if (filtros.pagina > 1) params.set("pagina", String(filtros.pagina));
  return params;
}

const DIA_MS = 86_400_000;

/** Período fechado de datas locais (YYYY-MM-DD) que termina hoje, no fuso de São Paulo. */
export function periodoDeDias(dias: number, agora: Date = new Date()): { inicio: string; fim: string } {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_NEGOCIO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
  const [ano, mes, dia] = hoje.split("-").map(Number);
  const fimMs = Date.UTC(ano ?? 1970, (mes ?? 1) - 1, dia ?? 1);
  const inicioMs = fimMs - (dias - 1) * DIA_MS;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { inicio: iso(inicioMs), fim: iso(fimMs) };
}
