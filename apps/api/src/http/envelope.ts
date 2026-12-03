import type { Response } from "express";
import type { CodigoErroApi } from "@mosaico-crm/contracts";

export const STATUS_POR_CODIGO: Record<CodigoErroApi, number> = {
  VALIDACAO: 400,
  SEM_SESSAO: 401,
  SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404,
  CONFLITO: 409,
  LIMITE: 429,
  INDISPONIVEL: 503,
  INTERNO: 500,
};

export interface ErroEnvelope {
  codigo: CodigoErroApi;
  mensagem: string;
  detalhes?: Record<string, string>;
}

export function requestIdDe(res: Response): string {
  const id: unknown = res.locals["requestId"];
  return typeof id === "string" ? id : "desconhecido";
}

/** Escreve o envelope `{ erro: { codigo, mensagem, requestId } }`. */
export function enviarErro(
  res: Response,
  erro: ErroEnvelope,
  statusForcado?: number,
  extra?: Record<string, unknown>,
): void {
  res.status(statusForcado ?? STATUS_POR_CODIGO[erro.codigo]).json({
    erro: {
      codigo: erro.codigo,
      mensagem: erro.mensagem,
      requestId: requestIdDe(res),
      ...(erro.detalhes ? { detalhes: erro.detalhes } : {}),
      ...extra,
    },
  });
}
