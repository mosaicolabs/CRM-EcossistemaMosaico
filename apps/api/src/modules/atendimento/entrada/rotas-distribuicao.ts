import type { RequestHandler, Response, Router } from "express";
import { analisar, consultaVazia, corpoRedistribuir, paramsLead, type RespostaRedistribuicao } from "@mosaico-crm/contracts";
import { falha, type Id } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, type Usuario } from "../../acesso/index.js";
import type { Distribuicao } from "../casos-de-uso/distribuicao.js";

export interface CasosDeUsoDistribuicao {
  distribuicao: Pick<Distribuicao<Usuario>, "redistribuir">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/**
 * Usuário ATIVO que trabalha leads (antes de validar a entrada). O caso de uso decide se ele é
 * gestor do lead: CEO; gestor de afiliados em lead AFILIADO; gestor de parceiro nas contas dele.
 */
const soQuemTrabalhaLeads: RequestHandler = (_req, res, next) => {
  const u = atorDe(res);
  if (u.estado !== "ATIVO" || !CAPACIDADES_POR_PERFIL[u.perfil].includes("leads.trabalhar")) {
    return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  }
  next();
};

/** `POST /leads/:id/responsavel {responsavelId}`: redistribuição manual pelo gestor (T1.5). */
export function montarRotasDistribuicao(rotas: Router, casos: CasosDeUsoDistribuicao): void {
  rotas.post("/leads/:id/responsavel", marcarRota, soQuemTrabalhaLeads, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoRedistribuir, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const leadId = params.valor.id as Id;
    const r = await casos.distribuicao.redistribuir(leadId, corpo.valor.responsavelId as Id, atorDe(res), {
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    const resposta: RespostaRedistribuicao = {
      leadId,
      responsavelId: r.valor.responsavelId,
      filaUsada: r.valor.filaUsada,
      naReserva: r.valor.naReserva,
    };
    res.json(resposta);
  });
}
