import type { CodigoErro, ErroDeDominio } from "./erros.js";

export type Resultado<T, E extends ErroDeDominio = ErroDeDominio> =
  | { ok: true; valor: T }
  | { ok: false; erro: E };

export function ok<T>(valor: T): { ok: true; valor: T } {
  return { ok: true, valor };
}

export function falha(
  codigo: Exclude<CodigoErro, "CONFLITO">,
  mensagem: string,
  detalhes?: Record<string, string>,
): { ok: false; erro: ErroDeDominio } {
  const erro: ErroDeDominio = detalhes ? { codigo, mensagem, detalhes } : { codigo, mensagem };
  return { ok: false, erro };
}

/**
 * Conflito de regra de negócio. O `motivo` é um código estável de vocabulário fechado (lista em
 * `MOTIVOS_ERRO`, `@mosaico-crm/contracts`); o CRM escolhe o texto por ele, nunca pela `mensagem`.
 * `extra` só nomeia campos, nunca leva valor nem dado pessoal.
 */
export function conflito(
  motivo: string,
  mensagem: string,
  extra?: Record<string, string>,
): { ok: false; erro: ErroDeDominio } {
  return { ok: false, erro: { codigo: "CONFLITO", mensagem, detalhes: { ...extra, motivo } } };
}
