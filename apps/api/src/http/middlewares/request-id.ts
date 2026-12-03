import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gera o id da requisição. Um `X-Request-Id` do cliente só vale se for um UUID. */
export const requestId: RequestHandler = (req, res, next) => {
  const recebido = req.headers["x-request-id"];
  const id = typeof recebido === "string" && UUID.test(recebido) ? recebido.toLowerCase() : randomUUID();
  res.locals["requestId"] = id;
  res.setHeader("X-Request-Id", id);
  next();
};
