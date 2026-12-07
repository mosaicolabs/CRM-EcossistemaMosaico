import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaCriterios,
  corpoAbrirAvaliacao,
  corpoAlterarCriterio,
  corpoCriarCriterio,
  corpoConfirmarLiberacao,
  corpoDecidirAvaliacao,
  corpoReabrirAvaliacao,
  corpoRegistrarEntrevista,
  corpoRetomarAvaliacao,
  corpoMarcarCriterio,
  corpoPublicarRegraNota,
  paramsCriterioAfiliado,
  paramsAvaliacaoLead,
  paramsAvaliacaoLeadCriterio,
  type RespostaAvaliacao,
  type RespostaCriterio,
  type RespostaNotaAvaliacao,
  type RespostaRegraNota,
} from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import { exigir, type Usuario } from "../../acesso/index.js";
import type {
  Avaliacao,
  AvaliacaoResumo,
  ContasParaDirecionar,
  Criterios,
  Decisoes,
  Entrevistas,
  Liberacoes,
  NotaResumo,
  Reaberturas,
  RegrasNota,
} from "../casos-de-uso/index.js";
import type { Criterio } from "../dominio/criterio.js";
import type { NotaDaAvaliacao, PesosRegraNota, RegraNota } from "../dominio/nota.js";

export interface CasosDeUsoAfiliados {
  criterios: Pick<Criterios, "listar" | "salvar" | "desativar">;
  avaliacao: Pick<Avaliacao, "abrir" | "marcar" | "obter" | "recalcularNota">;
  regras: Pick<RegrasNota, "ativa" | "historico" | "publicarNovaVersao">;
  entrevistas: Pick<Entrevistas, "registrar">;
  decisoes: Pick<Decisoes, "decidir">;
  reaberturas: Pick<Reaberturas, "reabrir" | "retomar">;
  liberacoes: Pick<Liberacoes, "confirmarLiberacao">;
  contas: Pick<ContasParaDirecionar, "listar">;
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

/** Liberação (Tarefa D): só `afiliados.liberar` (CEO), antes da validação. */
const soQuemLibera: RequestHandler = (_req, res, next) => {
  const permitido = exigir(atorDe(res), "afiliados.liberar");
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

const paraNota = (n: NotaResumo | NotaDaAvaliacao): RespostaNotaAvaliacao => ({
  id: n.id,
  regraVersao: n.regraVersao,
  total: n.total,
  parcelas: n.parcelas.map((p) => ({ campo: p.campo, valor: p.valor, pontos: p.pontos })),
  calculadaEm: n.calculadaEm.toISOString(),
  atorId: n.atorId,
});

const paraRegraNota = (r: RegraNota): RespostaRegraNota => ({
  id: r.id,
  versao: r.versao,
  ativa: r.ativa,
  pesos: r.pesos,
  bonusMorno: r.bonusMorno,
  criadaEm: r.criadaEm.toISOString(),
  criadaPor: r.criadaPor,
});

/** O zod marca as chaves ausentes de `partialRecord` como `undefined`: o domínio recebe só os valores. */
const semIndefinidos = (tabela: Record<string, number | undefined>): Record<string, number> =>
  Object.fromEntries(Object.entries(tabela).filter((par): par is [string, number] => par[1] !== undefined));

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
  notas: a.notas.map(paraNota),
  entrevistas: a.entrevistas.map((e) => ({
    id: e.id,
    realizadaEm: e.realizadaEm.toISOString(),
    entrevistadorId: e.entrevistadorId,
    anotacoes: e.anotacoes,
    registradaEm: e.registradaEm.toISOString(),
  })),
  decisoes: a.decisoes.map((d) => ({
    id: d.id,
    tipo: d.tipo,
    motivo: d.motivo,
    contaIds: [...d.contaIds],
    atorId: d.atorId,
    decididaEm: d.decididaEm.toISOString(),
  })),
  liberacao: a.liberacao ? { confirmadaPor: a.liberacao.confirmadaPor, confirmadaEm: a.liberacao.confirmadaEm.toISOString() } : null,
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
    const r = await casos.avaliacao.abrir(atorDe(res), corpo.valor.leadId as Id, requestIdDe(res));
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

  // Tarefa E: contas de parceiro para aprovar (id, nome e frente). Só quem avalia; a lista não marca nada.
  rotas.get("/contas-parceiro", marcarRota, soQuemAvalia, async (_req, res, next) => {
    const r = await casos.contas.listar(atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.map((c) => ({ id: c.id, nome: c.nome, codigoFrente: c.codigoFrente })) });
  });

  rotas.get("/regras-nota/ativa", marcarRota, soQuemAvalia, async (_req, res, next) => {
    const r = await casos.regras.ativa(atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json(r.valor ? paraRegraNota(r.valor) : null);
  });

  rotas.get("/regras-nota", marcarRota, soQuemAvalia, async (_req, res, next) => {
    const r = await casos.regras.historico(atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.map(paraRegraNota) });
  });

  rotas.post("/regras-nota", marcarRota, soQuemAvalia, async (req, res, next) => {
    const corpo = analisar(corpoPublicarRegraNota, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const pesos: PesosRegraNota = {
      vendas: semIndefinidos(corpo.valor.pesos.vendas),
      segmentos: semIndefinidos(corpo.valor.pesos.segmentos),
      pagamento: semIndefinidos(corpo.valor.pesos.pagamento),
      comoConheceu: semIndefinidos(corpo.valor.pesos.comoConheceu),
    };
    const r = await casos.regras.publicarNovaVersao(atorDe(res), pesos, corpo.valor.bonusMorno, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraRegraNota(r.valor));
  });

  rotas.post("/avaliacoes/:leadId/nota", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.avaliacao.recalcularNota(atorDe(res), params.valor.leadId as Id, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraAvaliacao(r.valor));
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

  // Tarefa C: entrevista, decisão, reabertura e retomada. Textos livres só no corpo (nunca na URL);
  // os casos de uso conferem permissão, alcance e jornada de novo.
  rotas.post("/avaliacoes/:leadId/entrevistas", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoRegistrarEntrevista, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.entrevistas.registrar(
      atorDe(res),
      params.valor.leadId as Id,
      { realizadaEm: new Date(corpo.valor.realizadaEm), anotacoes: corpo.valor.anotacoes },
      requestIdDe(res),
    );
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraAvaliacao(r.valor));
  });

  rotas.post("/avaliacoes/:leadId/decisao", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoDecidirAvaliacao, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.decisoes.decidir(
      params.valor.leadId as Id,
      corpo.valor.decisao,
      corpo.valor.frentes as Id[],
      corpo.valor.motivo ?? null,
      atorDe(res),
      requestIdDe(res),
    );
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  rotas.post("/avaliacoes/:leadId/reabrir", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoReabrirAvaliacao, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.reaberturas.reabrir(atorDe(res), params.valor.leadId as Id, corpo.valor.motivo, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  // Tarefa D: liberação manual no Sistema Comercial. Só o CEO (`afiliados.liberar`); a observação
  // é texto livre no corpo, nunca na URL.
  rotas.post("/avaliacoes/:leadId/liberacao", marcarRota, soQuemLibera, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoConfirmarLiberacao, req.body ?? {});
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.liberacoes.confirmarLiberacao(
      params.valor.leadId as Id,
      atorDe(res),
      corpo.valor.observacao ?? null,
      requestIdDe(res),
    );
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  rotas.post("/avaliacoes/:leadId/retomar", marcarRota, soQuemAvalia, async (req, res, next) => {
    const params = analisar(paramsAvaliacaoLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoRetomarAvaliacao, req.body ?? {});
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.reaberturas.retomar(atorDe(res), params.valor.leadId as Id, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.json(paraAvaliacao(r.valor));
  });

  return rotas;
}
