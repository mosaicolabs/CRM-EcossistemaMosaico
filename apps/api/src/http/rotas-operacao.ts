import { Router, type Response } from "express";
import { analisar, consultaOutboxFalhou, type RespostaOutboxFalhou } from "@mosaico-crm/contracts";
import { exigir, type Usuario } from "../modules/acesso/index.js";
import type { EventoFalhou } from "../infra/outbox/consulta-outbox-falhou.js";

export interface ConsultasOperacao {
  outboxFalhou: { listar(o: { limite: number; deslocamento: number }): Promise<{ itens: EventoFalhou[]; total: number }> };
}

/**
 * Consultas de operação do CRM, só para o CEO (capacidade `auditoria.ver`), montadas em
 * /api/crm/v1/operacao depois da autenticação. `GET /outbox/falhou` (M8): eventos do outbox que
 * desistiram, sem payload e sem o texto do erro.
 */
export function criarRotasOperacao(consultas: ConsultasOperacao): Router {
  const rotas = Router();
  rotas.get("/outbox/falhou", async (req, res: Response, next) => {
    res.locals["rotaModelo"] = `${req.baseUrl}/outbox/falhou`;
    const permitido = exigir(res.locals["usuario"] as Usuario, "auditoria.ver");
    if (!permitido.ok) return next(permitido.erro);
    const consulta = analisar(consultaOutboxFalhou, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { limite, deslocamento } = consulta.valor;
    const r = await consultas.outboxFalhou.listar({ limite, deslocamento });
    const resposta: RespostaOutboxFalhou = {
      itens: r.itens.map((e) => ({
        id: e.id,
        tipo: e.tipo,
        tentativas: e.tentativas,
        ocorridoEm: e.ocorridoEm.toISOString(),
        ultimaTentativaAgendadaEm: e.ultimaTentativaAgendadaEm.toISOString(),
      })),
      total: r.total,
      limite,
      deslocamento,
    };
    res.setHeader("Cache-Control", "no-store");
    res.json(resposta);
  });
  return rotas;
}
