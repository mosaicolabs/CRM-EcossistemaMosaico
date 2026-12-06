import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";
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
  /** Segredo do HMAC dos baldes: sem ele, o hash de um IPv4 se inverte por força bruta. */
  segredo: string;
}

export interface DependenciasRotasPublicas {
  receberLead: Pick<ReceberLead, "executar">;
  contador: ContadorDeLimite;
  relogio: Relogio;
}

/**
 * Chave do balde: HMAC-SHA256 com o segredo da instalação. O IP e a chave do formulário não ficam
 * gravados em claro e, sem o segredo, o hash não se reverte (o espaço IPv4 é pequeno demais para
 * um SHA-256 simples).
 */
const balde = (segredo: string, tipo: string, valor: string) =>
  createHmac("sha256", segredo).update(`${tipo}:${valor}`).digest("hex");

/** Expande um IPv6 válido em 8 grupos de 16 bits (aceita `::` e IPv4 embutido no fim). */
function gruposIpv6(ip: string): number[] {
  let texto = ip.split("%")[0] ?? ip;
  const ultimo = texto.slice(texto.lastIndexOf(":") + 1);
  if (isIPv4(ultimo)) {
    const [a = 0, b = 0, c = 0, d = 0] = ultimo.split(".").map(Number);
    texto = `${texto.slice(0, texto.lastIndexOf(":") + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [esq = "", dir] = texto.split("::");
  const parte = (t: string) => (t === "" ? [] : t.split(":").map((g) => parseInt(g, 16)));
  const a = parte(esq);
  if (dir === undefined) return a;
  const b = parte(dir);
  return [...a, ...Array<number>(8 - a.length - b.length).fill(0), ...b];
}

/**
 * Identidade do cliente para o balde por IP. IPv4 é por endereço; IPv4 mapeado em IPv6
 * (`::ffff:a.b.c.d`) conta como o IPv4; IPv6 é agrupado pelo prefixo /64, porque um único
 * cliente costuma controlar o /64 inteiro e trocaria de endereço a cada envio.
 */
export function identidadeDoIp(ip: string): string {
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return ip;
  const g = gruposIpv6(ip);
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    return `${(g[6] ?? 0) >> 8}.${(g[6] ?? 0) & 0xff}.${(g[7] ?? 0) >> 8}.${(g[7] ?? 0) & 0xff}`;
  }
  return `${g.slice(0, 4).map((x) => x.toString(16)).join(":")}::/64`;
}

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
 * e do parser JSON do CRM, com os seus próprios. Ordem: CORS → limite por IP (IPv6 por /64) → corpo
 * (16 kB) → esquema estrito → `ReceberLead` (anti-robô → limite por chave → resto).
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
    conferirLimite(deps, balde(config.segredo, "ip", identidadeDoIp(ip)), config.limitePorIp, config.janelaMs, res)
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
        const r = await deps.receberLead.executar(comando.valor, {
          requestId: String(res.locals["requestId"] ?? "desconhecido"),
          ip: req.ip ?? null,
          // O limite da chave só é consumido depois do anti-robô aprovado (a chave é pública).
          consumirLimiteDaChave: () =>
            conferirLimite(deps, balde(config.segredo, "chave", comando.valor.chaveFormulario), config.limitePorChave, config.janelaMs, res),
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
