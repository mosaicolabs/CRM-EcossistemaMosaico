import express, { type Express } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import {
  criarRotasAcesso,
  type CasosDeUsoAcesso,
  type Identidade,
} from "../modules/acesso/index.js";
import type { ConfigApi } from "./config.js";
import { enviarErro } from "./envelope.js";
import { autenticar } from "./middlewares/autenticacao.js";
import { cors } from "./middlewares/cors.js";
import { tratarErros } from "./middlewares/erros.js";
import { naoEncontrado } from "./middlewares/nao-encontrado.js";
import { requestId } from "./middlewares/request-id.js";

export interface DependenciasApp {
  config: ConfigApi;
  identidade: Identidade;
  casosDeUso: CasosDeUsoAcesso;
  logger: Logger;
}

/** Monta a API. A ordem dos middlewares é parte da segurança: não reordene sem revisão. */
export function criarApp(deps: DependenciasApp): Express {
  const { config, identidade, casosDeUso, logger } = deps;
  const app = express();

  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.set("trust proxy", config.trustProxy);
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => String(res.locals["requestId"]),
      customProps: (_req, res) => ({ requestId: res.locals["requestId"] }),
      // Sem corpo, sem cabeçalhos, sem query: só método, caminho e status.
      serializers: {
        req: (req: { method?: string; url?: string; raw?: { method?: string; url?: string } }) => ({
          method: req.method ?? req.raw?.method,
          url: (req.url ?? req.raw?.url ?? "").split("?")[0],
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
      redact: ["req.headers", "res.headers"],
    }),
  );
  app.use(cors(config.origensPermitidas));
  app.use(express.json({ limit: "100kb" }));
  app.use(
    "/api/crm",
    rateLimit({
      windowMs: config.janelaLimiteMs,
      limit: config.limiteRequisicoes,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (_req, res) => {
        enviarErro(res, { codigo: "LIMITE", mensagem: "Muitas requisições. Tente mais tarde." });
      },
    }),
  );

  app.get("/api/saude", (_req, res) => {
    res.json({ ok: true });
  });
  app.use(
    "/api/crm/v1",
    autenticar({ identidade, obterUsuarioAtual: casosDeUso.obterUsuarioAtual }),
    criarRotasAcesso(casosDeUso),
  );

  app.use(naoEncontrado);
  app.use(tratarErros(config));
  return app;
}
