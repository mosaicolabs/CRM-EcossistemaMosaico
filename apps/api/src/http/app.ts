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
      // Nunca o caminho cru (pode conter e-mail digitado na URL): só o modelo da rota casada,
      // gravado pelas rotas em res.locals; sem rota casada (404, 401), um texto fixo.
      customProps: (_req, res) => ({
        requestId: res.locals["requestId"],
        rota: typeof res.locals["rotaModelo"] === "string" ? res.locals["rotaModelo"] : "rota-desconhecida",
      }),
      serializers: {
        req: (req: { method?: string; raw?: { method?: string } }) => ({
          method: req.method ?? req.raw?.method,
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
      redact: ["req.headers", "res.headers"],
    }),
  );
  app.use(cors(config.origensPermitidas));
  app.use(express.json({ limit: "100kb" }));
  // Healthcheck do Docker: público, antes da limitação por IP (bate a cada poucos segundos) e da
  // autenticação. Não consulta o banco nem devolve versão, ambiente ou qualquer dado.
  app.get("/api/crm/v1/saude", (_req, res) => {
    res.locals["rotaModelo"] = "/api/crm/v1/saude";
    res.set("Cache-Control", "no-store");
    res.json({ status: "ok" });
  });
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
    res.locals["rotaModelo"] = "/api/saude";
    res.json({ ok: true });
  });
  app.use(
    "/api/crm/v1",
    autenticar({ identidade, obterUsuarioAtual: casosDeUso.obterUsuarioAtual }),
    criarRotasAcesso(casosDeUso),
  );

  app.use(naoEncontrado);
  app.use(tratarErros(config, logger));
  return app;
}
