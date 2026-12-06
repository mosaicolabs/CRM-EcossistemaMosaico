import { ehId, type Id } from "@mosaico-crm/kernel";

/**
 * Canal do PostgreSQL (`NOTIFY`/`LISTEN`) entre o worker, que grava os avisos, e a API, que segura
 * os WebSockets (R4). A carga é só `{usuarioId, tipo, id}`: nunca dado pessoal.
 */
export const CANAL_TEMPO_REAL = "crm_tempo_real";

/**
 * - `aviso`: há um aviso novo para o usuário (id = id do aviso);
 * - `desconectar`: o usuário foi desativado; a API fecha as conexões dele (id = id do usuário).
 */
export const TIPOS_SINAL = ["aviso", "desconectar"] as const;
export type TipoSinal = (typeof TIPOS_SINAL)[number];

export interface MensagemTempoReal {
  tipo: TipoSinal;
  id: Id;
}

export interface Sinal extends MensagemTempoReal {
  usuarioId: Id;
}

export function codificarSinal(sinal: Sinal): string {
  return JSON.stringify({ usuarioId: sinal.usuarioId, tipo: sinal.tipo, id: sinal.id });
}

/** Lê a carga do `NOTIFY`. Qualquer coisa fora do formato (campo a mais, id inválido) é `null`. */
export function lerSinal(carga: string | undefined): Sinal | null {
  if (typeof carga !== "string" || carga.length > 512) return null;
  let valor: unknown;
  try {
    valor = JSON.parse(carga);
  } catch {
    return null;
  }
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return null;
  const v = valor as Record<string, unknown>;
  if (Object.keys(v).length !== 3) return null;
  const { usuarioId, tipo, id } = v;
  if (!ehId(usuarioId) || !ehId(id)) return null;
  if (typeof tipo !== "string" || !(TIPOS_SINAL as readonly string[]).includes(tipo)) return null;
  return { usuarioId, tipo: tipo as TipoSinal, id };
}
