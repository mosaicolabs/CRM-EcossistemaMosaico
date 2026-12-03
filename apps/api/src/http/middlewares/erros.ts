import type { ErrorRequestHandler } from "express";
import type { Logger } from "pino";
import { CODIGOS_ERRO, type CodigoErroApi } from "@mosaico-crm/contracts";
import type { ConfigApi } from "../config.js";
import { enviarErro, type ErroEnvelope } from "../envelope.js";

/** Erro de negócio repassado por `next(erro)` (objeto `{ codigo, mensagem, detalhes? }` do kernel). */
function ehErroDeNegocio(valor: unknown): valor is ErroEnvelope {
  if (typeof valor !== "object" || valor === null) return false;
  const v = valor as { codigo?: unknown; mensagem?: unknown };
  return (
    typeof v.mensagem === "string" &&
    typeof v.codigo === "string" &&
    (CODIGOS_ERRO as readonly string[]).includes(v.codigo as CodigoErroApi)
  );
}

function tipoDe(erro: unknown): string | undefined {
  const t = (erro as { type?: unknown } | null)?.type;
  return typeof t === "string" ? t : undefined;
}

export function tratarErros(config: Pick<ConfigApi, "ambiente">, logger: Logger): ErrorRequestHandler {
  return (erro: unknown, req, res, next) => {
    if (res.headersSent) {
      next(erro);
      return;
    }
    if (ehErroDeNegocio(erro)) {
      enviarErro(res, erro);
      return;
    }
    const tipo = tipoDe(erro);
    if (tipo === "entity.too.large") {
      enviarErro(res, { codigo: "LIMITE", mensagem: "Corpo da requisição grande demais." }, 413);
      return;
    }
    const status = (erro as { status?: unknown } | null)?.status;
    if (tipo === "entity.parse.failed" || (typeof status === "number" && status >= 400 && status < 500)) {
      enviarErro(res, { codigo: "VALIDACAO", mensagem: "Requisição malformada." });
      return;
    }
    // Só o tipo do erro vai ao log: mensagens podem carregar dados pessoais.
    (req.log ?? logger).error({ tipoErro: erro instanceof Error ? erro.name : "desconhecido" }, "erro interno");
    enviarErro(
      res,
      { codigo: "INTERNO", mensagem: "Erro interno." },
      undefined,
      config.ambiente === "development" && erro instanceof Error ? { stack: erro.stack } : undefined,
    );
  };
}
