import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaListarAvisos,
  consultaVazia,
  paramsAviso,
  type RespostaAviso,
  type RespostaListaAvisos,
} from "@mosaico-crm/contracts";
import { falha, type Id } from "@mosaico-crm/kernel";
import type { Usuario } from "../../acesso/index.js";
import type { Avisos } from "../casos-de-uso/avisos.js";
import type { Aviso } from "../dominio/aviso.js";

export interface CasosDeUsoNotificacoes {
  avisos: Pick<Avisos, "listar" | "marcarLido">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;

const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/** Qualquer usuário ATIVO tem os próprios avisos; o resto recebe 403. */
const soAtivo: RequestHandler = (_req, res, next) => {
  if (atorDe(res).estado !== "ATIVO") return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  res.setHeader("Cache-Control", "no-store");
  next();
};

export const paraRespostaAviso = (a: Aviso): RespostaAviso => ({
  id: a.id,
  tipo: a.tipo,
  canal: a.canal,
  leadId: a.leadId,
  criadoEm: a.criadoEm.toISOString(),
  lidoEm: a.lidoEm ? a.lidoEm.toISOString() : null,
});

/**
 * Avisos internos (T1.8), montados em /api/crm/v1/notificacoes depois da autenticação:
 * `GET /avisos` (os de quem chama) e `POST /avisos/:id/lido`. O usuário vem sempre da sessão:
 * a consulta não aceita `usuarioId`, e o aviso de outra pessoa responde 404.
 */
export function criarRotasNotificacoes(casos: CasosDeUsoNotificacoes): Router {
  const rotas = Router();

  rotas.get("/avisos", marcarRota, soAtivo, async (req, res, next) => {
    const consulta = analisar(consultaListarAvisos, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { limite, deslocamento, naoLidos } = consulta.valor;
    const pagina = await casos.avisos.listar(atorDe(res).id, { limite, deslocamento, soNaoLidos: naoLidos === true });
    const resposta: RespostaListaAvisos = {
      itens: pagina.itens.map(paraRespostaAviso),
      total: pagina.total,
      naoLidos: pagina.naoLidos,
      limite,
      deslocamento,
    };
    res.json(resposta);
  });

  rotas.post("/avisos/:id/lido", marcarRota, soAtivo, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsAviso, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.avisos.marcarLido(atorDe(res).id, params.valor.id as Id);
    if (!r.ok) return next(r.erro);
    res.json(paraRespostaAviso(r.valor));
  });

  return rotas;
}
