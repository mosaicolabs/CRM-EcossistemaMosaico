import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaCriterios,
  corpoAbrirAvaliacao,
  corpoAlterarCriterio,
  corpoCriarCriterio,
  corpoMarcarCriterio,
  paramsCriterioAfiliado,
  paramsAvaliacaoLead,
  paramsAvaliacaoLeadCriterio,
  type RespostaAvaliacao,
  type RespostaCriterio,
} from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import { exigir, type Usuario } from "../../acesso/index.js";
import type { Avaliacao, AvaliacaoResumo, Criterios } from "../casos-de-uso/index.js";
import type { Criterio } from "../dominio/criterio.js";

export interface CasosDeUsoAfiliados {
  criterios: Pick<Criterios, "listar" | "salvar" | "desativar">;
  avaliacao: Pick<Avaliacao, "abrir" | "marcar" | "obter">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Grava o modelo da rota casada (sem valores) para o log. */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/** A permissão é conferida ANTES de validar a entrada: quem não avalia não aprende o contrato. */
const soQuemAvalia: RequestHandler = (_req, res, next) => {
  const permitido = exigir(atorDe(res), "afiliados.avaliar");
  if (!permitido.ok) return next(permitido.erro);
  next();
};

const paraCriterio = (c: Criterio): RespostaCriterio => ({
  id: c.id,
  nome: c.nome,
  descricao: c.descricao,
  ativo: c.ativo,
  ordem: c.ordem,
});

const paraAvaliacao = (a: AvaliacaoResumo): RespostaAvaliacao => ({
  id: a.id,
  leadId: a.leadId,
  estado: a.estado,
  criadoEm: a.criadoEm.toISOString(),
  atualizadoEm: a.atualizadoEm.toISOString(),
  marcacoes: a.marcacoes.map((m) => ({
    criterioId: m.criterioId,
    criterioNome: m.criterioNome,
    criterioAtivo: m.criterioAtivo,
    valor: m.valor,
    observacao: m.observacao,
    atualizadoEm: m.atualizadoEm.toISOString(),
  })),
  historico: a.historico.map((t) => ({
    de: t.de,
    para: t.para,
    atorId: t.atorId,
    ocorridoEm: t.ocorridoEm.toISOString(),
  })),
});

/**
 * Rotas do módulo `afiliados` (montadas em /api/crm/v1/afiliados, depois da autenticação). Quem não
 * tem `afiliados.avaliar` recebe `SEM_PERMISSAO` antes da validação. Os casos de uso conferem de novo.
 */
export function criarRotasAfiliados(casos: CasosDeUsoAfiliados): Router {
  const rotas = Router();

  rotas.get("/criterios", marcarRota, soQuemAvalia, async (req, res, next) => {
    const consulta = analisar(consultaCriterios, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.criterios.listar(atorDe(res), { incluirInativos: consulta.valor.incluirInativos });
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.map(paraCriterio) });
  });

  rotas.post("/criterios", marcarRota, soQuemAvalia, async (req, res, next) => {
    const corpo = analisar(corpoCriarCriterio, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.criterios.salvar(atorDe(res), { ...corpo.valor, requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraCriterio(r.valor));
  });

  rotas.put("/criterios/:id", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsCriterioAfiliado, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAlterarCriterio, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.criterios.salvar(atorDe(res), {
      ...corpo.valor,
      id: params.valor.id as Id,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraCriterio(r.valor));
  });

  rotas.post("/criterios/:id/desativar", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsCriterioAfiliado, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.criterios.desativar(atorDe(res), params.valor.id as Id, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.json(paraCriterio(r.valor));
  });

  rotas.post("/avaliacoes", marcarRota, soQuemAvalia, async (req, res, next) => {
    const corpo = analisar(corpoAbrirAvaliacao, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.avaliacao.abrir(atorDe(res), corpo.valor.leadId as Id);
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  rotas.get("/avaliacoes/:leadId", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.avaliacao.obter(atorDe(res), params.valor.leadId as Id);
    if (!r.ok) return next(r.erro);
    res.json(r.valor ? paraAvaliacao(r.valor) : null);
  });

  rotas.put("/avaliacoes/:leadId/criterios/:criterioId", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLeadCriterio, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoMarcarCriterio, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.avaliacao.marcar(
      params.valor.leadId as Id,
      params.valor.criterioId as Id,
      corpo.valor.valor,
      atorDe(res),
      corpo.valor.observacao ?? null,
    );
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  return rotas;
}
