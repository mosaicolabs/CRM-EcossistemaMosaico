import { Router, type RequestHandler, type Response } from "express";
import type { z } from "zod";
import {
  analisar,
  consultaListarFilas,
  consultaVazia,
  corpoAdicionarMembro,
  corpoAlterarFila,
  corpoAutoRedistribuicao,
  corpoCriarFila,
  corpoDefinirHorario,
  corpoDefinirPrazo,
  corpoDisponibilidade,
  paramsAtendente,
  paramsFila,
  paramsMembro,
  type IntervaloApi,
  type RespostaAtendente,
  type RespostaFila,
} from "@mosaico-crm/contracts";
import { falha, type Id, type Relogio } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, exigir, type Usuario } from "../../acesso/index.js";
import type { GerenciarAtendentes } from "../casos-de-uso/gerenciar-atendentes.js";
import type { GerenciarFilas } from "../casos-de-uso/gerenciar-filas.js";
import type { Atendente } from "../dominio/atendente.js";
import type { Fila } from "../dominio/fila.js";
import type { DiaSemana, IntervaloSemanal } from "../dominio/horario.js";
import { montarRotasDistribuicao, type CasosDeUsoDistribuicao } from "./rotas-distribuicao.js";
import { montarRotasFunis, type CasosDeUsoFunis } from "./rotas-funis.js";
import { montarRotasTrabalho, type CasosDeUsoTrabalho } from "./rotas-trabalho.js";

export interface CasosDeUsoAtendimento extends CasosDeUsoFunis, CasosDeUsoDistribuicao, CasosDeUsoTrabalho {
  /** Instante das consultas (prazo estourado, "hoje"). */
  relogio: Relogio;
  filas: Pick<
    GerenciarFilas<Usuario>,
    | "listar"
    | "criar"
    | "alterar"
    | "definirHorario"
    | "definirPrazo"
    | "ativar"
    | "desativar"
    | "definirAutoRedistribuicao"
    | "listarMembros"
    | "adicionarMembro"
    | "removerMembro"
  >;
  atendentes: Pick<
    GerenciarAtendentes<Usuario>,
    "consultar" | "definirHorarioTrabalho" | "consultarProprio" | "alterarDisponibilidade"
  >;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Grava o modelo da rota casada para o log, sem valores (ids ficam como `:id`). */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/** Permissão ANTES de validar a entrada: quem não pode não aprende nada do contrato. */
const soQuemConfigura: RequestHandler = (_req, res, next) => {
  const permitido = exigir(atorDe(res), "filas.configurar");
  if (!permitido.ok) return next(permitido.erro);
  next();
};

/** O próprio interruptor: usuário ATIVO com perfil que trabalha leads. */
const soQuemAtende: RequestHandler = (_req, res, next) => {
  const u = atorDe(res);
  if (u.estado !== "ATIVO" || !CAPACIDADES_POR_PERFIL[u.perfil].includes("leads.trabalhar")) {
    return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  }
  next();
};

const paraMinutos = (hora: string): number => {
  const [h, m] = hora.split(":");
  return Number(h) * 60 + Number(m);
};
const paraHora = (minutos: number): string =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
const gradeDaApi = (g: IntervaloApi[]): IntervaloSemanal[] =>
  g.map((i) => ({ dia: i.dia as DiaSemana, inicio: paraMinutos(i.inicio), fim: paraMinutos(i.fim) }));
const gradeParaApi = (g: IntervaloSemanal[] | null): IntervaloApi[] | null =>
  g === null ? null : g.map((i) => ({ dia: i.dia, inicio: paraHora(i.inicio), fim: paraHora(i.fim) }));

const paraFila = (f: Fila): RespostaFila => ({
  id: f.id,
  nome: f.nome,
  reserva: f.reserva,
  jornada: f.jornada,
  contas: f.contas,
  horario: gradeParaApi(f.horario),
  prazoPrimeiroContatoMin: f.prazoPrimeiroContatoMin,
  estado: f.estado,
  autoRedistribuir: f.autoRedistribuir,
});
const paraAtendente = (a: Atendente): RespostaAtendente => ({
  usuarioId: a.usuarioId,
  disponivel: a.disponivel,
  horarioTrabalho: gradeParaApi(a.horarioTrabalho),
});

/**
 * Rotas do módulo `atendimento` (montadas em /api/crm/v1/atendimento, depois da autenticação).
 * Filas, carteiras, horários e prazos: só quem tem `filas.configurar` (CEO); os casos de uso
 * conferem de novo. `/eu/*`: o atendente mexe só no próprio interruptor (o alvo é a sessão).
 */
export function criarRotasAtendimento(casos: CasosDeUsoAtendimento): Router {
  const rotas = Router();

  rotas.get("/filas", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaListarFilas, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.filas.listar(atorDe(res), consulta.valor);
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.itens.map(paraFila), total: r.valor.total, ...consulta.valor });
  });

  rotas.post("/filas", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(corpoCriarFila, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.filas.criar(atorDe(res), {
      ...corpo.valor,
      contas: corpo.valor.contas as Id[],
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraFila(r.valor));
  });

  /** Ações sobre uma fila (`/filas/:id...`), com corpo validado pelo esquema informado. */
  function acaoFila<C>(
    metodo: "patch" | "put" | "post",
    caminho: string,
    esquema: z.ZodType<C>,
    executar: (ator: Usuario, filaId: Id, corpo: C, requestId: string) => ReturnType<CasosDeUsoAtendimento["filas"]["ativar"]>,
  ): void {
    rotas[metodo](caminho, marcarRota, soQuemConfigura, async (req, res, next) => {
      const consulta = analisar(consultaVazia, req.query);
      if (!consulta.ok) return next(consulta.erro);
      const params = analisar(paramsFila, req.params);
      if (!params.ok) return next(params.erro);
      const corpo = analisar(esquema, req.body ?? {});
      if (!corpo.ok) return next(corpo.erro);
      const r = await executar(atorDe(res), params.valor.id as Id, corpo.valor, requestIdDe(res));
      if (!r.ok) return next(r.erro);
      res.json(paraFila(r.valor));
    });
  }

  acaoFila("patch", "/filas/:id", corpoAlterarFila, (a, filaId, c, requestId) =>
    casos.filas.alterar(a, { filaId, nome: c.nome, contas: c.contas as Id[] | undefined, requestId }),
  );
  acaoFila("put", "/filas/:id/horario", corpoDefinirHorario, (a, filaId, c, requestId) =>
    casos.filas.definirHorario(a, { filaId, intervalos: gradeDaApi(c.intervalos), requestId }),
  );
  acaoFila("put", "/filas/:id/prazo", corpoDefinirPrazo, (a, filaId, c, requestId) =>
    casos.filas.definirPrazo(a, { filaId, minutos: c.minutos, requestId }),
  );
  acaoFila("put", "/filas/:id/auto-redistribuicao", corpoAutoRedistribuicao, (a, filaId, c, requestId) =>
    casos.filas.definirAutoRedistribuicao(a, { filaId, ligada: c.ligada, requestId }),
  );
  acaoFila("post", "/filas/:id/ativar", consultaVazia, (a, filaId, _c, requestId) =>
    casos.filas.ativar(a, { filaId, requestId }),
  );
  acaoFila("post", "/filas/:id/desativar", consultaVazia, (a, filaId, _c, requestId) =>
    casos.filas.desativar(a, { filaId, requestId }),
  );

  rotas.get("/filas/:id/membros", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFila, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.filas.listarMembros(atorDe(res), { filaId: params.valor.id as Id });
    if (!r.ok) return next(r.erro);
    res.json({ itens: r.valor.map((m) => ({ usuarioId: m.usuarioId, desde: m.desde.toISOString() })) });
  });

  rotas.post("/filas/:id/membros", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsFila, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAdicionarMembro, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.filas.adicionarMembro(atorDe(res), {
      filaId: params.valor.id as Id,
      usuarioId: corpo.valor.usuarioId as Id,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(201).json({ usuarioId: r.valor.usuarioId, desde: r.valor.desde.toISOString() });
  });

  rotas.delete("/filas/:id/membros/:usuarioId", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsMembro, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.filas.removerMembro(atorDe(res), {
      filaId: params.valor.id as Id,
      usuarioId: params.valor.usuarioId as Id,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(204).end();
  });

  rotas.get("/atendentes/:usuarioId", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsAtendente, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.atendentes.consultar(atorDe(res), { usuarioId: params.valor.usuarioId as Id });
    if (!r.ok) return next(r.erro);
    res.json(paraAtendente(r.valor));
  });

  rotas.put("/atendentes/:usuarioId/horario", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsAtendente, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoDefinirHorario, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.atendentes.definirHorarioTrabalho(atorDe(res), {
      usuarioId: params.valor.usuarioId as Id,
      intervalos: gradeDaApi(corpo.valor.intervalos),
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraAtendente(r.valor));
  });

  rotas.get("/eu", marcarRota, soQuemAtende, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.atendentes.consultarProprio(atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json(paraAtendente(r.valor));
  });

  rotas.put("/eu/disponibilidade", marcarRota, soQuemAtende, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(corpoDisponibilidade, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.atendentes.alterarDisponibilidade(atorDe(res), {
      disponivel: corpo.valor.disponivel,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraAtendente(r.valor));
  });

  montarRotasFunis(rotas, casos);
  montarRotasDistribuicao(rotas, casos);
  montarRotasTrabalho(rotas, casos, casos.relogio);

  return rotas;
}
