import type { RequestHandler } from "express";
import { falha } from "@mosaico-crm/kernel";
import type { Identidade, ObterSessaoPortal } from "../../modules/acesso/index.js";
import { requestIdDe } from "../envelope.js";

const BEARER = /^Bearer ([A-Za-z0-9._~+/=-]{1,4096})$/;

/**
 * Autenticação do portal: só `Authorization: Bearer <token>`, verificado no app Clerk do PORTAL.
 * A sessão (conta de portal, conta e nível) é lida do banco do CRM a cada requisição, sem cache:
 * conta bloqueada perde o acesso na próxima chamada. Nada disso vem do token. O resultado vai para
 * `res.locals["sessaoPortal"]`.
 */
export function autenticarPortal(deps: {
  identidade: Identidade;
  obterSessao: Pick<ObterSessaoPortal, "executar">;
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
    const sessao = await deps.obterSessao.executar({
      idExterno: identidade.valor.idExterno,
      emailVerificado: identidade.valor.emailVerificado,
      requestId: requestIdDe(res),
    });
    if (!sessao.ok) {
      next(sessao.erro);
      return;
    }
    res.locals["sessaoPortal"] = sessao.valor;
    next();
  };
}
