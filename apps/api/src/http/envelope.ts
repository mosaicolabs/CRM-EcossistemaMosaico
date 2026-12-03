import type { Response } from "express";
import type { CodigoErroApi } from "@mosaico-crm/contracts";
import type { CodigoErro } from "@mosaico-crm/kernel";

export const STATUS_POR_CODIGO: Record<CodigoErroApi, number> = {
  VALIDACAO: 400,
  SEM_SESSAO: 401,
  SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404,
  CONFLITO: 409,
  LIMITE: 429,
  INDISPONIVEL: 503,
  INTERNO: 500,
  FILA_SEM_RESPONSAVEL: 409,
  CHAVE_INVALIDA: 400,
  CHAVE_INATIVA: 409,
};

/**
 * Os códigos do kernel e os da API precisam ser o mesmo conjunto: um código do kernel que a API
 * não conhece viraria 500. Estas duas linhas quebram o typecheck se os conjuntos divergirem.
 */
const kernelCabeNaApi: CodigoErro extends CodigoErroApi ? true : never = true;
const apiCabeNoKernel: CodigoErroApi extends CodigoErro ? true : never = true;
void kernelCabeNaApi;
void apiCabeNoKernel;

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
