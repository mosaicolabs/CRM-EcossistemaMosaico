import type { RequestHandler } from "express";

/**
 * CORS por lista fechada. Só `Authorization` e `Content-Type`, sem credenciais por cookie.
 * Origem fora da lista não recebe nenhum cabeçalho `Access-Control-*`.
 */
export function cors(origensPermitidas: readonly string[]): RequestHandler {
  const lista = new Set(origensPermitidas);
  return (req, res, next) => {
    const origem = req.headers.origin;
    res.vary("Origin");
    const permitida = typeof origem === "string" && lista.has(origem);
    if (permitida) {
      res.setHeader("Access-Control-Allow-Origin", origem);
      res.setHeader("Access-Control-Expose-Headers", "X-Request-Id");
    }
    if (req.method === "OPTIONS") {
      if (permitida) {
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
      }
      res.status(204).end();
      return;
    }
    next();
  };
}
