import { createHash } from "node:crypto";
import express, { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { analisar, comandoReceberLead, LIMITE_CORPO_PUBLICO } from "@mosaico-crm/contracts";
import type { Relogio } from "@mosaico-crm/kernel";
import type { ContadorDeLimite } from "../casos-de-uso/portas.js";
import type { ReceberLead } from "../casos-de-uso/receber-lead.js";

export const ROTA_LEADS_PUBLICA = "/api/publico/v1/leads";

export interface ConfigPortaPublica {
  /** `CRM_ORIGENS_PUBLICAS`: origens de navegador aceitas (lista explícita, sem credenciais). */
  origens: readonly string[];
  /** Envios por IP do cliente na janela. */
  limitePorIp: number;
  /** Envios por chave de formulário na janela. */
  limitePorChave: number;
  janelaMs: number;
}

export interface DependenciasRotasPublicas {
  receberLead: Pick<ReceberLead, "executar">;
  contador: ContadorDeLimite;
  relogio: Relogio;
}

/** Chave do balde: hash (o IP e a chave do formulário não ficam gravados em claro). */
const balde = (tipo: string, valor: string) => createHash("sha256").update(`${tipo}:${valor}`).digest("hex");

/**
 * CORS da porta pública: só as origens de `CRM_ORIGENS_PUBLICAS`, só `POST` e `Content-Type`,
 * nunca credenciais. Requisição de navegador com `Origin` fora da lista é recusada no servidor
 * (403), não só pelo navegador. Sem `Origin` (servidor a servidor, proxy do site): segue.
 */
function corsPublico(origens: readonly string[]): RequestHandler {
  const lista = new Set(origens);
  return (req, res, next) => {
    const origem = req.headers.origin;
    res.vary("Origin");
    const temOrigem = typeof origem === "string";
    const permitida = temOrigem && lista.has(origem);
    if (permitida) res.setHeader("Access-Control-Allow-Origin", origem);
    if (req.method === "OPTIONS") {
      if (permitida) {
        res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
      }
      res.status(204).end();
      return;
    }
    if (temOrigem && !permitida) {
      next({ codigo: "SEM_PERMISSAO", mensagem: "Origem não permitida." });
      return;
    }
    next();
  };
}

/** Janela fixa por balde; excedeu → `LIMITE` (429) com `Retry-After` em segundos. */
async function conferirLimite(
  deps: DependenciasRotasPublicas,
  chave: string,
  limite: number,
  janelaMs: number,
  res: Response,
): Promise<boolean> {
  const agora = deps.relogio.agora();
  const { total, reiniciaEm } = await deps.contador.incrementar(chave, janelaMs, agora);
  if (total <= limite) return true;
  const segundos = Math.max(1, Math.ceil((reiniciaEm.getTime() - agora.getTime()) / 1000));
  res.setHeader("Retry-After", String(segundos));
  return false;
}

const LIMITE_EXCEDIDO = { codigo: "LIMITE", mensagem: "Muitos envios. Tente mais tarde." } as const;

/**
 * Porta pública de leads (D10): `POST /api/publico/v1/leads`, sem sessão. Montada ANTES do CORS
 * e do parser JSON do CRM, com os seus próprios. Ordem: CORS → limite por IP → corpo (16 kB) →
 * esquema estrito → limite por chave → `ReceberLead`.
 *
 * Nada do corpo vai para log, URL ou resposta de erro (só o nome do campo).
 */
export function criarRotasPublicas(deps: DependenciasRotasPublicas, config: ConfigPortaPublica): Router {
  const rotas = Router();
  rotas.use((_req, res, next) => {
    res.locals["rotaModelo"] = ROTA_LEADS_PUBLICA;
    res.set("Cache-Control", "no-store");
    next();
  });
  rotas.use(corsPublico(config.origens));

  const porIp: RequestHandler = (req, res, next) => {
    // `req.ip` segue o `trust proxy` do app: o X-Forwarded-For só conta vindo de proxy confiável.
    const ip = req.ip ?? req.socket.remoteAddress ?? "desconhecido";
    conferirLimite(deps, balde("ip", ip), config.limitePorIp, config.janelaMs, res)
      .then((dentro) => (dentro ? next() : next(LIMITE_EXCEDIDO)))
      .catch(next);
  };

  rotas.post(
    "/leads",
    porIp,
    express.json({ limit: LIMITE_CORPO_PUBLICO, strict: true }),
    (req: Request, res: Response, next: NextFunction) => {
      void (async () => {
        const comando = analisar(comandoReceberLead, req.body);
        if (!comando.ok) return next(comando.erro);
        const dentro = await conferirLimite(
          deps,
          balde("chave", comando.valor.chaveFormulario),
          config.limitePorChave,
          config.janelaMs,
          res,
        );
        if (!dentro) return next(LIMITE_EXCEDIDO);
        const r = await deps.receberLead.executar(comando.valor, {
          requestId: String(res.locals["requestId"] ?? "desconhecido"),
          ip: req.ip ?? null,
        });
        if (!r.ok) {
          // Só o código interno vai ao log (sem dado pessoal); a resposta não leva a causa.
          if (r.erro.causa) req.log?.warn({ causa: r.erro.causa }, "captacao indisponivel");
          const { codigo, mensagem, detalhes } = r.erro;
          return next(detalhes ? { codigo, mensagem, detalhes } : { codigo, mensagem });
        }
        res.status(201).json({ protocolo: r.valor.protocolo });
      })().catch(next);
    },
  );
  // Qualquer outro método ou caminho da porta pública: 404 do app (sem listar nada).
  return rotas;
}
