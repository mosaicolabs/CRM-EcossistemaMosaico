import type { RequestHandler } from "express";
import { enviarErro } from "../envelope.js";

export const naoEncontrado: RequestHandler = (_req, res) => {
  enviarErro(res, { codigo: "NAO_ENCONTRADO", mensagem: "Recurso não encontrado." });
};
