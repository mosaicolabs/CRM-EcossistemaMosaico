import { Router, type RequestHandler, type Response } from "express";
import type { z } from "zod";
import {
  analisar,
  consultaListarCampanhas,
  consultaListarChaves,
  consultaListarContas,
  consultaListarLandings,
  consultaListarNichos,
  consultaListarOfertas,
  consultaVazia,
  corpoAlterarChave,
  corpoAlterarConta,
  corpoAlterarLanding,
  corpoAlterarOferta,
  corpoCriarCampanha,
  corpoCriarChave,
  corpoCriarConta,
  corpoCriarLanding,
  corpoCriarNicho,
  corpoCriarOferta,
  corpoRenomear,
  paramsCatalogo,
  type RespostaCampanha,
  type RespostaChave,
  type RespostaConta,
  type RespostaLanding,
  type RespostaNicho,
  type RespostaOferta,
} from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";
import { exigir, type Usuario } from "../../acesso/index.js";
import type {
  AtivarChave,
  GerenciarCampanhas,
  GerenciarChaves,
  GerenciarContas,
  GerenciarLandings,
  GerenciarNichos,
  GerenciarOfertas,
} from "../casos-de-uso/index.js";
import type { Pagina, Paginacao } from "../casos-de-uso/portas.js";
import type { Campanha, Nicho } from "../dominio/campanha-nicho.js";
import type { ChaveFormulario } from "../dominio/chave.js";
import type { Conta } from "../dominio/conta.js";
import type { Landing } from "../dominio/landing.js";
import type { Oferta } from "../dominio/oferta.js";

type Metodos<T, K extends keyof T> = Pick<T, K>;

export interface CasosDeUsoCatalogo {
  contas: Metodos<GerenciarContas, "listar" | "criar" | "alterar" | "remover">;
  ofertas: Metodos<GerenciarOfertas, "listar" | "criar" | "alterar" | "remover">;
  campanhas: Metodos<GerenciarCampanhas, "listar" | "criar" | "alterar" | "remover">;
  nichos: Metodos<GerenciarNichos, "listar" | "criar" | "alterar" | "remover">;
  landings: Metodos<GerenciarLandings, "listar" | "criar" | "alterar" | "remover">;
  chaves: Metodos<GerenciarChaves, "listar" | "criar" | "alterar" | "remover" | "desativar">;
  ativarChave: Metodos<AtivarChave, "executar">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);
const idOuNulo = (v: string | null | undefined) => v as Id | null | undefined;

/** Grava o modelo da rota casada (ex.: /api/crm/v1/catalogo/chaves/:id/ativar) para o log, sem valores. */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/** A permissão é conferida ANTES de validar a entrada: quem não pode não aprende nada do contrato. */
const soQuemConfigura: RequestHandler = (_req, res, next) => {
  const permitido = exigir(atorDe(res), "catalogo.configurar");
  if (!permitido.ok) return next(permitido.erro);
  next();
};

const paraConta = (c: Conta): RespostaConta => ({
  id: c.id,
  tipo: c.tipo,
  nome: c.nome,
  nivelPortal: c.nivelPortal,
  codigoFrente: c.codigoFrente,
});
const paraOferta = (o: Oferta): RespostaOferta => ({
  id: o.id,
  contaId: o.contaId,
  nome: o.nome,
  jornada: o.jornada,
  aquisicao: o.aquisicao,
});
const paraCampanha = (c: Campanha): RespostaCampanha => ({ id: c.id, contaId: c.contaId, ofertaId: c.ofertaId, nome: c.nome });
const paraNicho = (n: Nicho): RespostaNicho => ({ id: n.id, campanhaId: n.campanhaId, nome: n.nome });
const paraLanding = (l: Landing): RespostaLanding => ({
  id: l.id,
  contaId: l.contaId,
  campanhaId: l.campanhaId,
  nichoId: l.nichoId,
  chaveId: l.chaveId,
  nome: l.nome,
  subdominio: l.subdominio,
});
const paraChave = (c: ChaveFormulario): RespostaChave => ({
  id: c.id,
  valor: c.valor,
  rotulo: c.rotulo,
  jornada: c.jornada,
  contaId: c.contaId,
  ofertaId: c.ofertaId,
  campanhaId: c.campanhaId,
  nichoId: c.nichoId,
  filaId: c.filaId,
  estado: c.estado,
  ativadaEm: c.ativadaEm ? c.ativadaEm.toISOString() : null,
});

interface DefRecurso<Item, Resp, Q extends Paginacao, C, A> {
  caminho: string;
  consulta: z.ZodType<Q>;
  corpoCriar: z.ZodType<C>;
  corpoAlterar: z.ZodType<A>;
  resposta: (item: Item) => Resp;
  listar: (ator: Usuario, consulta: Q) => Promise<Resultado<Pagina<Item>>>;
  criar: (ator: Usuario, corpo: C, requestId: string) => Promise<Resultado<Item>>;
  alterar: (ator: Usuario, id: Id, corpo: A, requestId: string) => Promise<Resultado<Item>>;
  remover: (ator: Usuario, id: Id, requestId: string) => Promise<Resultado<void>>;
}

/** Monta GET (lista paginada), POST, PATCH /:id e DELETE /:id de um recurso do catálogo. */
function recurso<Item, Resp, Q extends Paginacao, C, A>(rotas: Router, d: DefRecurso<Item, Resp, Q, C, A>): void {
  rotas.get(d.caminho, marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(d.consulta, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await d.listar(atorDe(res), consulta.valor);
    if (!r.ok) return next(r.erro);
    res.json({
      itens: r.valor.itens.map(d.resposta),
      total: r.valor.total,
      limite: consulta.valor.limite,
      deslocamento: consulta.valor.deslocamento,
    });
  });

  rotas.post(d.caminho, marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(d.corpoCriar, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await d.criar(atorDe(res), corpo.valor, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.status(201).json(d.resposta(r.valor));
  });

  rotas.patch(`${d.caminho}/:id`, marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsCatalogo, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(d.corpoAlterar, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await d.alterar(atorDe(res), params.valor.id as Id, corpo.valor, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.json(d.resposta(r.valor));
  });

  rotas.delete(`${d.caminho}/:id`, marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsCatalogo, req.params);
    if (!params.ok) return next(params.erro);
    const r = await d.remover(atorDe(res), params.valor.id as Id, requestIdDe(res));
    if (!r.ok) return next(r.erro);
    res.status(204).end();
  });
}

/**
 * Rotas do módulo `catalogo` (montadas em /api/crm/v1/catalogo, depois da autenticação). Só quem
 * tem `catalogo.configurar` (CEO) lê ou escreve; os casos de uso conferem de novo.
 */
export function criarRotasCatalogo(casos: CasosDeUsoCatalogo): Router {
  const rotas = Router();

  recurso(rotas, {
    caminho: "/contas",
    consulta: consultaListarContas,
    corpoCriar: corpoCriarConta,
    corpoAlterar: corpoAlterarConta,
    resposta: paraConta,
    listar: (a, q) => casos.contas.listar(a, q),
    criar: (a, c, requestId) => casos.contas.criar(a, { ...c, requestId }),
    alterar: (a, id, c, requestId) => casos.contas.alterar(a, { ...c, id, requestId }),
    remover: (a, id, requestId) => casos.contas.remover(a, { id, requestId }),
  });

  recurso(rotas, {
    caminho: "/ofertas",
    consulta: consultaListarOfertas,
    corpoCriar: corpoCriarOferta,
    corpoAlterar: corpoAlterarOferta,
    resposta: paraOferta,
    listar: (a, q) => casos.ofertas.listar(a, { ...q, contaId: q.contaId as Id | undefined }),
    criar: (a, c, requestId) => casos.ofertas.criar(a, { ...c, contaId: c.contaId as Id, requestId }),
    alterar: (a, id, c, requestId) => casos.ofertas.alterar(a, { ...c, id, requestId }),
    remover: (a, id, requestId) => casos.ofertas.remover(a, { id, requestId }),
  });

  recurso(rotas, {
    caminho: "/campanhas",
    consulta: consultaListarCampanhas,
    corpoCriar: corpoCriarCampanha,
    corpoAlterar: corpoRenomear,
    resposta: paraCampanha,
    listar: (a, q) => casos.campanhas.listar(a, { ...q, ofertaId: q.ofertaId as Id | undefined }),
    criar: (a, c, requestId) => casos.campanhas.criar(a, { ...c, ofertaId: c.ofertaId as Id, requestId }),
    alterar: (a, id, c, requestId) => casos.campanhas.alterar(a, { nome: c.nome, id, requestId }),
    remover: (a, id, requestId) => casos.campanhas.remover(a, { id, requestId }),
  });

  recurso(rotas, {
    caminho: "/nichos",
    consulta: consultaListarNichos,
    corpoCriar: corpoCriarNicho,
    corpoAlterar: corpoRenomear,
    resposta: paraNicho,
    listar: (a, q) => casos.nichos.listar(a, { ...q, campanhaId: q.campanhaId as Id | undefined }),
    criar: (a, c, requestId) => casos.nichos.criar(a, { ...c, campanhaId: c.campanhaId as Id, requestId }),
    alterar: (a, id, c, requestId) => casos.nichos.alterar(a, { nome: c.nome, id, requestId }),
    remover: (a, id, requestId) => casos.nichos.remover(a, { id, requestId }),
  });

  recurso(rotas, {
    caminho: "/landings",
    consulta: consultaListarLandings,
    corpoCriar: corpoCriarLanding,
    corpoAlterar: corpoAlterarLanding,
    resposta: paraLanding,
    listar: (a, q) => casos.landings.listar(a, { ...q, contaId: q.contaId as Id | undefined }),
    criar: (a, c, requestId) =>
      casos.landings.criar(a, {
        ...c,
        contaId: c.contaId as Id,
        campanhaId: idOuNulo(c.campanhaId),
        nichoId: idOuNulo(c.nichoId),
        chaveId: idOuNulo(c.chaveId),
        requestId,
      }),
    alterar: (a, id, c, requestId) =>
      casos.landings.alterar(a, { ...c, chaveId: idOuNulo(c.chaveId), id, requestId }),
    remover: (a, id, requestId) => casos.landings.remover(a, { id, requestId }),
  });

  recurso(rotas, {
    caminho: "/chaves",
    consulta: consultaListarChaves,
    corpoCriar: corpoCriarChave,
    corpoAlterar: corpoAlterarChave,
    resposta: paraChave,
    listar: (a, q) => casos.chaves.listar(a, { ...q, ofertaId: q.ofertaId as Id | undefined }),
    criar: (a, c, requestId) =>
      casos.chaves.criar(a, {
        ...c,
        ofertaId: c.ofertaId as Id,
        campanhaId: idOuNulo(c.campanhaId),
        nichoId: idOuNulo(c.nichoId),
        filaId: idOuNulo(c.filaId),
        requestId,
      }),
    alterar: (a, id, c, requestId) =>
      casos.chaves.alterar(a, { ...c, filaId: idOuNulo(c.filaId), id, requestId }),
    remover: (a, id, requestId) => casos.chaves.remover(a, { id, requestId }),
  });

  rotas.post("/chaves/:id/ativar", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsCatalogo, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.ativarChave.executar(atorDe(res), {
      chaveId: params.valor.id as Id,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraChave(r.valor));
  });

  rotas.post("/chaves/:id/desativar", marcarRota, soQuemConfigura, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsCatalogo, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.chaves.desativar(atorDe(res), { id: params.valor.id as Id, requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    res.json(paraChave(r.valor));
  });

  return rotas;
}
