import type { CodigoErro, ErroDeDominio } from "./erros.js";

export type Resultado<T, E extends ErroDeDominio = ErroDeDominio> =
  | { ok: true; valor: T }
  | { ok: false; erro: E };

export function ok<T>(valor: T): { ok: true; valor: T } {
  return { ok: true, valor };
}

export function falha(
  codigo: CodigoErro,
  mensagem: string,
  detalhes?: Record<string, string>,
): { ok: false; erro: ErroDeDominio } {
  const erro: ErroDeDominio = detalhes ? { codigo, mensagem, detalhes } : { codigo, mensagem };
  return { ok: false, erro };
}
