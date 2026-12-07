import { Router, type RequestHandler, type Response } from "express";
import { analisar, consultaPainelAfiliados, consultaPainelEquipe, consultaPainelFunil, paramsEmpresa } from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, type Usuario } from "../../acesso/index.js";
import type { Empresas } from "../casos-de-uso/empresas.js";
import type { Painel } from "../casos-de-uso/painel.js";
import type { PainelAfiliados } from "../casos-de-uso/afiliados.js";
import type { AtorPainel, FiltrosPainel } from "../dominio/escopo.js";

export interface CasosDeUsoPainel {
  painel: Pick<Painel, "funil" | "equipe">;
  empresas: Pick<Empresas, "listar" | "obter">;
  afiliados: Pick<PainelAfiliados, "resumo">;
}

/**
 * O ator vem da sessão (perfil, estado e carteira lidos do banco do CRM), nunca do cliente. A
 * permissão é a capacidade `painel.ver` da matriz do `acesso`, conferida de novo no domínio.
 */
export const atorPainelDe = (u: Usuario): AtorPainel => ({
  id: u.id,
  perfil: u.perfil,
  estado: u.estado,
  contasNaCarteira: u.contasNaCarteira,
  podeVerPainel: CAPACIDADES_POR_PERFIL[u.perfil].includes("painel.ver"),
  podeVerAfiliados: CAPACIDADES_POR_PERFIL[u.perfil].includes("afiliados.avaliar"),
});

const atorDe = (res: Response): AtorPainel => atorPainelDe(res.locals["usuario"] as Usuario);

const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  // Agregados internos: não ficam em cache de navegador nem de proxy.
  res.setHeader("Cache-Control", "no-store");
  next();
};

const filtrosDe = (c: { jornada?: FiltrosPainel["jornada"]; contaId?: string; campanhaId?: string; nichoId?: string }): FiltrosPainel => ({
  ...(c.jornada ? { jornada: c.jornada } : {}),
  ...(c.contaId ? { contaId: c.contaId as Id } : {}),
  ...(c.campanhaId ? { campanhaId: c.campanhaId as Id } : {}),
  ...(c.nichoId ? { nichoId: c.nichoId as Id } : {}),
});

/**
 * Painel inicial (T1.9), montado em /api/crm/v1/painel depois da autenticação:
 * `GET /funil` e `GET /equipe`. Só agregados. O escopo (CEO, gestor de afiliados, gestor de
 * parceiro com a conta da carteira) é decidido no caso de uso; o atendente recebe 403.
 */
export function criarRotasPainel(casos: CasosDeUsoPainel): Router {
  const rotas = Router();

  rotas.get("/funil", marcarRota, async (req, res, next) => {
    const consulta = analisar(consultaPainelFunil, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { inicio, fim, agrupamento, ...resto } = consulta.valor;
    const r = await casos.painel.funil(atorDe(res), { inicio, fim, agrupamento, ...filtrosDe(resto) });
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  // Seção Afiliados (plano 005, Tarefa G): só CEO e gestor de afiliados; o resto recebe 403.
  rotas.get("/afiliados", marcarRota, async (req, res, next) => {
    const consulta = analisar(consultaPainelAfiliados, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.afiliados.resumo(atorDe(res), consulta.valor);
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  rotas.get("/equipe", marcarRota, async (req, res, next) => {
    const consulta = analisar(consultaPainelEquipe, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { inicio, fim, ...resto } = consulta.valor;
    const r = await casos.painel.equipe(atorDe(res), { inicio, fim, ...filtrosDe(resto) });
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  // Empresas do portfólio (Tarefa H): cartões e detalhe. A capacidade e o escopo (carteira do
  // gestor de parceiro, afiliados só para CEO e gestor de afiliados) são decididos no caso de uso.
  rotas.get("/empresas", marcarRota, async (_req, res, next) => {
    const r = await casos.empresas.listar(atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  rotas.get("/empresas/:id", marcarRota, async (req, res, next) => {
    const params = analisar(paramsEmpresa, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.empresas.obter(atorDe(res), params.valor.id as Id);
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  return rotas;
}
