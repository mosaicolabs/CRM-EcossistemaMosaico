import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaListarUsuarios,
  consultaVazia,
  corpoAlterarContas,
  corpoAlterarPerfil,
  corpoConvidarUsuario,
  paramsUsuario,
  type RespostaEu,
  type RespostaListaUsuarios,
  type RespostaUsuario,
} from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";
import type {
  AlterarContasDoGestor,
  AlterarPerfil,
  ConvidarUsuario,
  DesativarUsuario,
  ListarUsuarios,
  ObterUsuarioAtual,
} from "../casos-de-uso/index.js";
import { exigir } from "../casos-de-uso/exigir.js";
import { CAPACIDADES_POR_PERFIL } from "../dominio/capacidades.js";
import type { Usuario } from "../dominio/usuario.js";

export interface CasosDeUsoAcesso {
  obterUsuarioAtual: Pick<ObterUsuarioAtual, "executar">;
  convidarUsuario: Pick<ConvidarUsuario, "executar">;
  alterarPerfil: Pick<AlterarPerfil, "executar">;
  alterarContas: Pick<AlterarContasDoGestor, "executar">;
  desativarUsuario: Pick<DesativarUsuario, "executar">;
  listarUsuarios: Pick<ListarUsuarios, "executar">;
}

function paraEu(u: Usuario): RespostaEu {
  return { id: u.id, nome: u.nome, perfil: u.perfil, capacidades: [...CAPACIDADES_POR_PERFIL[u.perfil]] };
}

function paraUsuario(u: Usuario): RespostaUsuario {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    perfil: u.perfil,
    estado: u.estado,
    contas: [...u.contasNaCarteira],
  };
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Grava o modelo da rota casada (ex.: /api/crm/v1/usuarios/:id/desativar) para o log, sem valores. */
const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/**
 * Rotas do módulo `acesso` (montadas em /api/crm/v1, depois da autenticação). Erros seguem por
 * `next(erro)` para o middleware do envelope. A permissão é conferida ANTES de validar o corpo.
 */
export function criarRotasAcesso(casos: CasosDeUsoAcesso): Router {
  const rotas = Router();

  rotas.get("/eu", marcarRota, (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    res.json(paraEu(atorDe(res)));
  });

  rotas.get("/usuarios", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaListarUsuarios, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.listarUsuarios.executar(ator, consulta.valor);
    if (!r.ok) return next(r.erro);
    const corpo: RespostaListaUsuarios = {
      itens: r.valor.itens.map(paraUsuario),
      total: r.valor.total,
      limite: consulta.valor.limite,
      deslocamento: consulta.valor.deslocamento,
    };
    res.json(corpo);
  });

  rotas.post("/usuarios/convites", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const corpo = analisar(corpoConvidarUsuario, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.convidarUsuario.executar(ator, {
      ...corpo.valor,
      contas: corpo.valor.contas as Id[] | undefined,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.status(201).json(paraUsuario(r.valor));
  });

  rotas.patch("/usuarios/:id/perfil", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsUsuario, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAlterarPerfil, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.alterarPerfil.executar(ator, {
      usuarioId: params.valor.id as Id,
      perfil: corpo.valor.perfil,
      contas: corpo.valor.contas as Id[] | undefined,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraUsuario(r.valor));
  });

  rotas.patch("/usuarios/:id/contas", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsUsuario, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAlterarContas, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.alterarContas.executar(ator, {
      usuarioId: params.valor.id as Id,
      contas: corpo.valor.contas as Id[],
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraUsuario(r.valor));
  });

  rotas.post("/usuarios/:id/desativar", marcarRota, async (req, res, next) => {
    const ator = atorDe(res);
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsUsuario, req.params);
    if (!params.ok) return next(params.erro);
    const r: Resultado<Usuario> = await casos.desativarUsuario.executar(ator, {
      usuarioId: params.valor.id as Id,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json(paraUsuario(r.valor));
  });

  return rotas;
}
