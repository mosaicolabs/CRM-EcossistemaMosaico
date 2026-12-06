import type { IncomingMessage } from "node:http";
import type { Express } from "express";
import { identidadeDoIp } from "../modules/captacao/index.js";

type ConfiaNoProxy = (endereco: string, salto: number) => boolean;

/**
 * IP do cliente num upgrade de WebSocket, com a MESMA regra do `req.ip` do Express (`trust
 * proxy`): anda o `X-Forwarded-For` da direita para a esquerda enquanto o salto é um proxy
 * confiável. Conexão direta de fora da lista ignora o cabeçalho (não dá para forjar o IP).
 */
export function ipDoUpgrade(req: IncomingMessage, confia: ConfiaNoProxy): string {
  const direto = req.socket.remoteAddress ?? "desconhecido";
  const cabecalho = req.headers["x-forwarded-for"];
  const encaminhados = (Array.isArray(cabecalho) ? cabecalho.join(",") : (cabecalho ?? ""))
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .reverse();
  const cadeia = [direto, ...encaminhados];
  for (let i = 0; i < cadeia.length - 1; i++) {
    if (!confia(cadeia[i]!, i)) return cadeia[i]!;
  }
  return cadeia[cadeia.length - 1]!;
}

/** Chave do limite por IP do tempo real: o IP pela regra do app, com IPv6 agrupado por /64. */
export function criarChaveDoIp(app: Express): (req: IncomingMessage) => string {
  const confia = app.get("trust proxy fn") as ConfiaNoProxy;
  return (req) => identidadeDoIp(ipDoUpgrade(req, confia));
}
