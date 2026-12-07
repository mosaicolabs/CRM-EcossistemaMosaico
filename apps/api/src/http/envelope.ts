import type { Response } from "express";
import { MOTIVOS_ERRO, type CodigoErroApi } from "@mosaico-crm/contracts";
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

/** Motivo enviado quando um CONFLITO sai sem motivo ou com motivo fora do vocabulário (erro de programação). */
export const MOTIVO_DESCONHECIDO = "MOTIVO_DESCONHECIDO";

const MOTIVOS_VALIDOS: ReadonlySet<string> = new Set(MOTIVOS_ERRO);

/** Vocabulário fechado: todo CONFLITO sai com `detalhes.motivo` de `MOTIVOS_ERRO`; senão, motivo genérico. */
function garantirMotivo(res: Response, erro: ErroEnvelope): ErroEnvelope["detalhes"] {
  if (erro.codigo !== "CONFLITO") return erro.detalhes;
  const motivo = erro.detalhes?.["motivo"];
  if (motivo !== undefined && MOTIVOS_VALIDOS.has(motivo)) return erro.detalhes;
  // Só o fato (sem mensagem nem valores) vai ao log: é bug do código, não dado do cliente.
  res.req?.log?.error({ tipoErro: "CONFLITO_SEM_MOTIVO_VALIDO" }, "erro de programação: conflito sem motivo estável");
  return { ...erro.detalhes, motivo: MOTIVO_DESCONHECIDO };
}

/** Escreve o envelope `{ erro: { codigo, mensagem, requestId } }`. */
export function enviarErro(
  res: Response,
  erro: ErroEnvelope,
  statusForcado?: number,
  extra?: Record<string, unknown>,
): void {
  const detalhes = garantirMotivo(res, erro);
  res.status(statusForcado ?? STATUS_POR_CODIGO[erro.codigo]).json({
    erro: {
      codigo: erro.codigo,
      mensagem: erro.mensagem,
      requestId: requestIdDe(res),
      ...(detalhes ? { detalhes } : {}),
      ...extra,
    },
  });
}
