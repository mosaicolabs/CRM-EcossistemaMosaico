import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaFunilPortal,
  consultaLeadsPortal,
  consultaResumoPortal,
  paramsLeadPortal,
  respostaFunilPortal,
  respostaLandingsPortal,
  respostaLeadPortalDetalhe,
  respostaListaLeadsPortal,
  respostaResumoPortal,
} from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import type { ConsultasPortal } from "../casos-de-uso/consultas-portal.js";
import { PoliticaPortal, type SessaoDoPortal } from "../dominio/politica.js";

/**
 * Rotas do parceiro, montadas em `/api/portal/v1` DEPOIS do `autenticarPortal` (a sessão já está em
 * `res.locals["sessaoPortal"]`, lida do banco do CRM). A política decide antes de validar a entrada:
 * quem não tem o nível não aprende o contrato. A saída passa pelo esquema do nível antes do envio
 * (`parse` falha em campo a mais, então nada escapa em silêncio).
 */

const sessaoDe = (res: Response): SessaoDoPortal => res.locals["sessaoPortal"] as SessaoDoPortal;

/** Ids já validados como UUID pelo contrato: viram `Id` na fronteira (o resto do domínio usa `Id`). */
function comIds<T extends { campanhaId?: string | undefined; nichoId?: string | undefined; contaId?: string | undefined }>(
  pedido: T,
): Omit<T, "campanhaId" | "nichoId" | "contaId"> & { campanhaId?: Id | undefined; nichoId?: Id | undefined; contaId?: Id | undefined } {
  return pedido as Omit<T, "campanhaId" | "nichoId" | "contaId"> & { campanhaId?: Id | undefined; nichoId?: Id | undefined; contaId?: Id | undefined };
}

const marcarRota =
  (modelo: string): RequestHandler =>
  (_req, res, next) => {
    res.locals["rotaModelo"] = modelo;
    next();
  };

/** Permissão antes da validação: lista e detalhe de lead só para nível 2 ou 3. */
const exigirVerLeads: RequestHandler = (_req, res, next) => {
  const permitido = PoliticaPortal.permitir(sessaoDe(res), "ver_leads");
  if (!permitido.ok) return next(permitido.erro);
  next();
};

export function criarRotasParceiros(consultas: ConsultasPortal): Router {
  const rotas = Router();

  rotas.get("/resumo", marcarRota("/api/portal/v1/resumo"), async (req, res, next) => {
    const pedido = analisar(consultaResumoPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.resumo(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaResumoPortal.parse(r.valor));
  });

  rotas.get("/funil", marcarRota("/api/portal/v1/funil"), async (req, res, next) => {
    const pedido = analisar(consultaFunilPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.funil(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaFunilPortal.parse(r.valor));
  });

  rotas.get("/landings", marcarRota("/api/portal/v1/landings"), async (_req, res, next) => {
    const r = await consultas.landings(sessaoDe(res));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaLandingsPortal.parse({ itens: r.valor }));
  });

  rotas.get("/leads", marcarRota("/api/portal/v1/leads"), exigirVerLeads, async (req, res, next) => {
    const pedido = analisar(consultaLeadsPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.listarLeads(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaListaLeadsPortal.parse(r.valor));
  });

  rotas.get("/leads/:id", marcarRota("/api/portal/v1/leads/:id"), exigirVerLeads, async (req, res, next) => {
    const params = analisar(paramsLeadPortal, req.params);
    if (!params.ok) return next(params.erro);
    const r = await consultas.detalheLead(sessaoDe(res), params.valor.id as Id);
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaLeadPortalDetalhe.parse(r.valor));
  });

  return rotas;
}
