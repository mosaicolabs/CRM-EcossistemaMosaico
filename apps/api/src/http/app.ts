import express, { Router, type Express } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { pinoHttp } from "pino-http";
import type { Logger } from "pino";
import {
  criarRotasAcesso,
  criarRotasContasPortal,
  type CasosDeUsoAcesso,
  type CasosDeUsoContasPortal,
  type Identidade,
} from "../modules/acesso/index.js";
import { criarRotasAtendimento, type CasosDeUsoAtendimento } from "../modules/atendimento/index.js";
import { criarRotasPublicas, type DependenciasRotasPublicas } from "../modules/captacao/index.js";
import { criarRotasCatalogo, type CasosDeUsoCatalogo } from "../modules/catalogo/index.js";
import { criarRotasAfiliados, type CasosDeUsoAfiliados } from "../modules/afiliados/index.js";
import { criarRotasNotificacoes, type CasosDeUsoNotificacoes } from "../modules/notificacoes/index.js";
import { criarRotasPainel, type CasosDeUsoPainel } from "../modules/painel/index.js";
import type { ConfigApi } from "./config.js";
import { enviarErro } from "./envelope.js";
import { autenticar } from "./middlewares/autenticacao.js";
import { cors } from "./middlewares/cors.js";
import { tratarErros } from "./middlewares/erros.js";
import { naoEncontrado } from "./middlewares/nao-encontrado.js";
import { requestId } from "./middlewares/request-id.js";
import { criarRotasOperacao, type ConsultasOperacao } from "./rotas-operacao.js";
import { criarRotasPortal, type DependenciasPortal } from "./rotas-portal.js";

export interface DependenciasApp {
  config: ConfigApi;
  identidade: Identidade;
  casosDeUso: CasosDeUsoAcesso;
  /** Contas de portal (plano 006, Tarefa A): gerenciadas só pelo CEO, em `/contas-portal`. */
  contasPortal: CasosDeUsoContasPortal;
  /** Provedores do portal (`/api/portal/v1`). Ausente sem `CRM_PORTAL_CLERK_SECRET_KEY`: responde 503. */
  portal?: DependenciasPortal;
  catalogo: CasosDeUsoCatalogo;
  /** Avaliação e critérios de afiliados (Fase 2, Tarefa A). */
  afiliados: CasosDeUsoAfiliados;
  atendimento: CasosDeUsoAtendimento;
  /** Porta pública de leads (`/api/publico/v1`). */
  captacao: DependenciasRotasPublicas;
  /** Avisos internos (T1.8). */
  notificacoes: CasosDeUsoNotificacoes;
  /** Painel inicial: funil e equipe (T1.9). */
  painel: CasosDeUsoPainel;
  /** Consultas de operação só do CEO (outbox em FALHOU, M8). */
  operacao: ConsultasOperacao;
  logger: Logger;
}

/** Monta a API. A ordem dos middlewares é parte da segurança: não reordene sem revisão. */
export function criarApp(deps: DependenciasApp): Express {
  const { config, identidade, casosDeUso, contasPortal, portal, catalogo, afiliados, atendimento, captacao, notificacoes, painel, operacao, logger } = deps;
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
  // Porta pública de leads: sem sessão, com CORS, corpo e limites próprios. Fica antes do CORS e
  // do parser JSON do CRM, que não valem para ela.
  app.use(
    "/api/publico/v1",
    criarRotasPublicas(captacao, {
      origens: config.origensPublicas,
      limitePorIp: config.publico.limitePorIp,
      limitePorChave: config.publico.limitePorChave,
      janelaMs: config.publico.janelaMs,
      segredo: config.limiteSegredo,
    }),
  );
  // Portal do parceiro: CORS, limite, JSON e autenticação próprios (origens e Clerk do portal). Fica
  // antes do CORS do CRM, que não vale para ele: origem do CRM não ganha acesso ao portal.
  app.use(
    "/api/portal/v1",
    criarRotasPortal({
      origens: config.portal?.origensPermitidas ?? [],
      limiteRequisicoes: config.limiteRequisicoes,
      janelaLimiteMs: config.janelaLimiteMs,
      ...(portal ? { portal } : {}),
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
  // Uma autenticação só para todo o /api/crm/v1; os módulos montam as rotas dentro dele.
  const crm = Router();
  crm.use(criarRotasAcesso(casosDeUso));
  crm.use("/contas-portal", criarRotasContasPortal(contasPortal));
  crm.use("/catalogo", criarRotasCatalogo(catalogo));
  crm.use("/afiliados", criarRotasAfiliados(afiliados));
  crm.use("/atendimento", criarRotasAtendimento(atendimento));
  crm.use("/notificacoes", criarRotasNotificacoes(notificacoes));
  crm.use("/painel", criarRotasPainel(painel));
  crm.use("/operacao", criarRotasOperacao(operacao));
  app.use(
    "/api/crm/v1",
    autenticar({ identidade, obterUsuarioAtual: casosDeUso.obterUsuarioAtual }),
    crm,
  );

  app.use(naoEncontrado);
  app.use(tratarErros(config, logger));
  return app;
}
