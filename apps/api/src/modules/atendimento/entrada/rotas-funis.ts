import type { RequestHandler, Response, Router } from "express";
import {
  analisar,
  consultaListarFunis,
  consultaVazia,
  corpoAlterarEtapa,
  corpoCriarEtapa,
  corpoCorrigirEtapa,
  corpoCriarFunil,
  corpoExcluirEtapa,
  corpoMoverEtapa,
  corpoRenomearFunil,
  paramsEtapa,
  paramsFunil,
  paramsLead,
  type RespostaEtapa,
  type RespostaFunil,
} from "@mosaico-crm/contracts";
import { falha, type Id } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, exigir, type Usuario } from "../../acesso/index.js";
import type { Etapas } from "../casos-de-uso/etapas.js";
import type { GerenciarFunis } from "../casos-de-uso/gerenciar-funis.js";
import type { Etapa, Funil } from "../dominio/funil.js";

export interface CasosDeUsoFunis {
  funis: Pick<
    GerenciarFunis<Usuario>,
    "listar" | "buscar" | "criarProprio" | "renomear" | "excluir" | "criarEtapa" | "alterarEtapa" | "excluirEtapa"
  >;
  etapas: Pick<Etapas<Usuario>, "mover" | "corrigirPeloGestor">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Grava o modelo da rota casada para o log, sem valores (ids ficam como `:id`). */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/** Permissão ANTES de validar a entrada: quem não pode não aprende nada do contrato. */
const soQuemConfiguraFunis: RequestHandler = (_req, res, next) => {
  const permitido = exigir(atorDe(res), "funis.configurar");
  if (!permitido.ok) return next(permitido.erro);
  next();
};

/** Mover etapa: usuário ATIVO que trabalha leads; o caso de uso confere o lead (CEO ou responsável). */
const soQuemTrabalhaLeads: RequestHandler = (_req, res, next) => {
  const u = atorDe(res);
  if (u.estado !== "ATIVO" || !CAPACIDADES_POR_PERFIL[u.perfil].includes("leads.trabalhar")) {
    return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  }
  next();
};

export const paraEtapa = (e: Etapa): RespostaEtapa => ({
  id: e.id,
  funilId: e.funilId,
  nome: e.nome,
  categoriaBase: e.categoriaBase,
  ordem: e.ordem,
  exemploFicticio: e.exemploFicticio,
});
export const paraFunil = (f: Funil): RespostaFunil => ({
  id: f.id,
  nome: f.nome,
  escopo: f.escopo,
  contaId: f.contaId,
  campanhaId: f.campanhaId,
  etapas: f.etapas.map(paraEtapa),
});

/**
 * Rotas de funis e etapas (no roteador de /api/crm/v1/atendimento). Configuração: só quem tem
 * `funis.configurar` (CEO); os casos de uso conferem de novo. `POST /leads/:id/etapa`: CEO ou o
 * responsável pelo lead; quem não pode recebe 404.
 */
export function montarRotasFunis(rotas: Router, casos: CasosDeUsoFunis): void {
  rotas.get("/funis", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaListarFunis, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.funis.listar(atorDe(res), consulta.valor);
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.itens.map(paraFunil), total: r.valor.total, ...consulta.valor });
  });

  rotas.post("/funis", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(corpoCriarFunil, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const c = corpo.valor;
    const requestId = requestIdDe(res);
    const r = await casos.funis.criarProprio(
      atorDe(res),
      c.escopo === "CONTA"
        ? { escopo: "CONTA", contaId: c.contaId as Id, nome: c.nome, requestId }
        : { escopo: "CAMPANHA", campanhaId: c.campanhaId as Id, nome: c.nome, requestId },
    );
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraFunil(r.valor));
  });

  rotas.get("/funis/:id", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFunil, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.funis.buscar(atorDe(res), { funilId: params.valor.id as Id });
    if (!r.ok) return next(r.erro);
    res.json(paraFunil(r.valor));
  });

  rotas.patch("/funis/:id", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFunil, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoRenomearFunil, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.funis.renomear(atorDe(res), {
      funilId: params.valor.id as Id,
      nome: corpo.valor.nome,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraFunil(r.valor));
  });

  rotas.delete("/funis/:id", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFunil, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.funis.excluir(atorDe(res), { funilId: params.valor.id as Id, requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    res.status(204).end();
  });

  rotas.post("/funis/:id/etapas", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFunil, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoCriarEtapa, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.funis.criarEtapa(atorDe(res), {
      funilId: params.valor.id as Id,
      nome: corpo.valor.nome,
      categoriaBase: corpo.valor.categoriaBase,
      ordem: corpo.valor.ordem,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraEtapa(r.valor));
  });

  rotas.patch("/funis/:id/etapas/:etapaId", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsEtapa, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAlterarEtapa, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.funis.alterarEtapa(atorDe(res), {
      funilId: params.valor.id as Id,
      etapaId: params.valor.etapaId as Id,
      ...corpo.valor,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraEtapa(r.valor));
  });

  // POST (e não DELETE) porque leva corpo: destino dos leads e, se o destino for PERDIDO, o motivo.
  rotas.post("/funis/:id/etapas/:etapaId/excluir", marcarRota, soQuemConfiguraFunis, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsEtapa, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoExcluirEtapa, req.body ?? {});
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.funis.excluirEtapa(atorDe(res), {
      funilId: params.valor.id as Id,
      etapaId: params.valor.etapaId as Id,
      destinoEtapaId: corpo.valor.destinoEtapaId as Id | undefined,
      motivo: corpo.valor.motivo,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(r.valor);
  });

  rotas.post("/leads/:id/etapa", marcarRota, soQuemTrabalhaLeads, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoMoverEtapa, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const { proxima } = corpo.valor;
    const r = await casos.etapas.mover(params.valor.id as Id, corpo.valor.etapaId as Id, atorDe(res), corpo.valor.motivo, {
      requestId: requestIdDe(res),
      // Obrigatória ao reabrir um lead GANHO/PERDIDO; o caso de uso ignora nos outros movimentos.
      ...(proxima
        ? {
            proxima: {
              descricao: proxima.descricao,
              vencimento: new Date(proxima.vencimento),
              ...(proxima.tipo ? { tipo: proxima.tipo } : {}),
            },
          }
        : {}),
    });
    if (!r.ok) return next(r.erro);
    res.json({
      id: r.valor.lead.id,
      jornada: r.valor.lead.jornada,
      funilId: r.valor.lead.funilId,
      etapaId: r.valor.lead.etapaId,
      categoriaBase: r.valor.etapa.categoriaBase,
      estado: r.valor.estado,
    });
  });

  // Correção do gestor (plano 006, Tarefa C; D11): o motivo é obrigatório e fica só no movimento.
  rotas.post("/leads/:id/corrigir-etapa", marcarRota, soQuemTrabalhaLeads, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoCorrigirEtapa, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const { proxima } = corpo.valor;
    const r = await casos.etapas.corrigirPeloGestor(params.valor.id as Id, corpo.valor.etapaId as Id, atorDe(res), {
      motivoCorrecao: corpo.valor.motivoCorrecao,
      requestId: requestIdDe(res),
      ...(proxima
        ? {
            proxima: {
              descricao: proxima.descricao,
              vencimento: new Date(proxima.vencimento),
              ...(proxima.tipo ? { tipo: proxima.tipo } : {}),
            },
          }
        : {}),
    });
    if (!r.ok) return next(r.erro);
    res.json({
      id: r.valor.lead.id,
      jornada: r.valor.lead.jornada,
      funilId: r.valor.lead.funilId,
      etapaId: r.valor.lead.etapaId,
      categoriaBase: r.valor.etapa.categoriaBase,
      estado: r.valor.estado,
    });
  });
}
