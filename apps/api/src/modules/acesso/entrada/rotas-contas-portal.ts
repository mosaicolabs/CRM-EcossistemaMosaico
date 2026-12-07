import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaVazia,
  corpoConvidarContaPortal,
  paramsContaPortal,
  type RespostaContaPortal,
} from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import type {
  BloquearContaPortal,
  ConvidarContaPortal,
  ListarContasPortal,
  LiberarContaPortal,
} from "../casos-de-uso/index.js";
import { exigir } from "../casos-de-uso/exigir.js";
import { mascararEmail, type ContaPortal } from "../dominio/index.js";
import type { Usuario } from "../dominio/usuario.js";

export interface CasosDeUsoContasPortal {
  convidar: Pick<ConvidarContaPortal, "executar">;
  liberar: Pick<LiberarContaPortal, "executar">;
  bloquear: Pick<BloquearContaPortal, "executar">;
  listar: Pick<ListarContasPortal, "executar">;
}

/** Visão da conta de portal para o CRM: o e-mail sai só mascarado. */
function paraResposta(c: Pick<ContaPortal, "contaId" | "estado" | "email">): RespostaContaPortal {
  return { contaId: c.contaId, estado: c.estado, emailMascarado: mascararEmail(c.email) };
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Grava o modelo da rota casada para o log, sem valores. */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/**
 * Rotas do portal no CRM (montadas em /api/crm/v1/contas-portal, depois da autenticação). Só o CEO
 * (`portal.gerenciar`). A permissão é conferida ANTES de validar o corpo, como no resto do módulo.
 */
export function criarRotasContasPortal(casos: CasosDeUsoContasPortal): Router {
  const rotas = Router();

  rotas.get("/", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.listar.executar(ator);
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  rotas.post("/", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(corpoConvidarContaPortal, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.convidar.executar(ator, {
      contaId: corpo.valor.contaId as Id,
      email: corpo.valor.email,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraResposta(r.valor));
  });

  rotas.post("/:contaId/liberar", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsContaPortal, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.liberar.executar(params.valor.contaId as Id, { ator, requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    res.json(paraResposta(r.valor));
  });

  rotas.post("/:contaId/bloquear", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "portal.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsContaPortal, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.bloquear.executar(params.valor.contaId as Id, { ator, requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    res.json(paraResposta(r.valor));
  });

  return rotas;
}
