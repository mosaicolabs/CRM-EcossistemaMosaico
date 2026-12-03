import type { RequestHandler } from "express";
import { falha } from "@mosaico-crm/kernel";
import type { Identidade, ObterUsuarioAtual } from "../../modules/acesso/index.js";
import { requestIdDe } from "../envelope.js";

const BEARER = /^Bearer ([A-Za-z0-9._~+/=-]{1,4096})$/;

/**
 * Só `Authorization: Bearer <token>`. Verifica o token no provedor e RESOLVE o usuário no CRM a
 * cada requisição (sem cache de perfil): desativar alguém vale já na próxima chamada.
 * O papel nunca vem do cliente; vem do banco do CRM.
 */
export function autenticar(deps: {
  identidade: Identidade;
  obterUsuarioAtual: Pick<ObterUsuarioAtual, "executar">;
}): RequestHandler {
  return async (req, res, next) => {
    const cabecalho = req.headers.authorization;
    const token = typeof cabecalho === "string" ? BEARER.exec(cabecalho)?.[1] : undefined;
    if (!token) {
      next(falha("SEM_SESSAO", "Sessão ausente ou inválida.").erro);
      return;
    }
    const identidade = await deps.identidade.verificarToken(token);
    if (!identidade.ok) {
      next(identidade.erro);
      return;
    }
    const usuario = await deps.obterUsuarioAtual.executar({
      idExterno: identidade.valor.idExterno,
      emailVerificado: identidade.valor.emailVerificado,
      requestId: requestIdDe(res),
    });
    if (!usuario.ok) {
      next(usuario.erro);
      return;
    }
    res.locals["usuario"] = usuario.valor;
    next();
  };
}
