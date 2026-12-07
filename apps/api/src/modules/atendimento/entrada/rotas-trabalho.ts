import type { RequestHandler, Response, Router } from "express";
import {
  analisar,
  consultaContatos,
  consultaListarLeads,
  consultaMinhasTarefas,
  consultaVazia,
  corpoAdicionarNota,
  corpoConcluirTarefa,
  corpoEntregarLead,
  paramsLead,
  paramsTarefa,
  type RespostaConclusaoTarefa,
  type RespostaContatos,
  type RespostaFichaLead,
  type RespostaItemLinha,
  type RespostaLeadResumo,
  type RespostaListaLeads,
  type RespostaLinhaDoTempo,
  type RespostaMinhasTarefas,
  type RespostaNota,
  type RespostaRotulosDaFila,
  type RespostaTarefa,
} from "@mosaico-crm/contracts";
import { falha, type Id, type Relogio } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, type Usuario } from "../../acesso/index.js";
import type { BuscarContatos, ConsultaDeContatos, ItemContato } from "../casos-de-uso/buscar-contatos.js";
import type { Entrega } from "../casos-de-uso/entrega.js";
import type { Tarefas } from "../casos-de-uso/tarefas.js";
import type { ConsultaLeads, FichaDoLead, Linha, Notas } from "../casos-de-uso/trabalho-no-lead.js";
import type { LeadResumo, TarefaResumo } from "../casos-de-uso/portas-trabalho.js";
import type { DetalhesDoLead } from "../dominio/entrada.js";
import type { Tarefa } from "../dominio/tarefa.js";
import type { ItemLinha } from "../dominio/trabalho.js";
import { paraFunil } from "./rotas-funis.js";

export interface CasosDeUsoTrabalho {
  tarefas: Pick<Tarefas<Usuario>, "concluir" | "minhasDoDia">;
  linha: Pick<Linha<Usuario>, "do">;
  leads: Pick<ConsultaLeads<Usuario>, "listar" | "ficha" | "funilDoLead" | "rotulosDaFila">;
  notas: Pick<Notas<Usuario>, "adicionar">;
  contatos: Pick<BuscarContatos<Usuario>, "buscar">;
  /** Entrega do lead ao parceiro (plano 006, Tarefa C). */
  entrega: Pick<Entrega<Usuario>, "entregar">;
}

const atorDe = (res: Response): Usuario => res.locals["usuario"] as Usuario;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

const marcarRota: RequestHandler = (req, res, next) => {
  res.locals["rotaModelo"] = `${req.baseUrl}${typeof req.route?.path === "string" ? req.route.path : ""}`;
  next();
};

/**
 * Usuário ATIVO com perfil que vê leads, antes de validar a entrada. O escopo (filas, contas,
 * jornada) é conferido nos casos de uso, que filtram no servidor e respondem `NAO_ENCONTRADO`
 * para lead fora da visibilidade.
 */
const soQuemVeLeads: RequestHandler = (_req, res, next) => {
  const u = atorDe(res);
  if (u.estado !== "ATIVO" || !CAPACIDADES_POR_PERFIL[u.perfil].includes("leads.ver")) {
    return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  }
  next();
};
const soQuemTrabalhaLeads: RequestHandler = (_req, res, next) => {
  const u = atorDe(res);
  if (u.estado !== "ATIVO" || !CAPACIDADES_POR_PERFIL[u.perfil].includes("leads.trabalhar")) {
    return next(falha("SEM_PERMISSAO", "Sem permissão para esta ação.").erro);
  }
  next();
};

/** Dados pessoais: a resposta não pode ficar em cache intermediário nem no do navegador. */
const semCache: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

const paraTarefaResumo = (t: TarefaResumo) => ({ ...t, vencimento: t.vencimento.toISOString() });

export const paraLeadResumo = (l: LeadResumo): RespostaLeadResumo => ({
  id: l.id,
  jornada: l.jornada,
  contaId: l.contaId,
  ofertaId: l.ofertaId,
  campanhaId: l.campanhaId,
  nichoId: l.nichoId,
  funilId: l.funilId,
  etapaId: l.etapaId,
  categoriaBase: l.categoriaBase,
  estado: l.estado,
  responsavelId: l.responsavelId,
  filaId: l.filaId,
  naReserva: l.naReserva,
  nome: l.nome,
  morno: l.morno,
  criadoEm: l.criadoEm.toISOString(),
  tarefa: l.tarefa ? paraTarefaResumo(l.tarefa) : null,
});

const paraTarefa = (t: Tarefa): RespostaTarefa => ({
  id: t.id,
  leadId: t.leadId,
  tipo: t.tipo,
  descricao: t.descricao,
  vencimento: t.vencimento.toISOString(),
  estado: t.estado,
  prazoEstouradoEm: iso(t.prazoEstouradoEm),
  encerradaEm: iso(t.encerradaEm),
  criadoEm: t.criadoEm.toISOString(),
});

const paraDetalhes = (d: DetalhesDoLead | null): RespostaFichaLead["detalhes"] => {
  if (!d) return null;
  if (d.jornada === "AFILIADO") {
    return { ...d, interesse: d.interesse ? { ...d.interesse, em: d.interesse.em.toISOString() } : null };
  }
  return d;
};

const paraFicha = (f: FichaDoLead): RespostaFichaLead => ({
  lead: paraLeadResumo(f.lead),
  motivoPerda: f.motivoPerda,
  contato: f.dados.contato,
  detalhes: paraDetalhes(f.dados.detalhes),
  atribuicoes: f.atribuicoes.map((a) => ({ ...a, recebidoEm: a.recebidoEm.toISOString() })),
  tarefaAberta: f.tarefaAberta ? paraTarefa(f.tarefaAberta) : null,
  possivelMesmoContato: f.possivelMesmoContato,
  entregueEm: f.entregueEm?.toISOString() ?? null,
  controleEtapa: f.controleEtapa,
});

const paraItemContato = (i: ItemContato) => ({ ...i, ultimaAtividadeEm: i.ultimaAtividadeEm.toISOString() });

const paraItemLinha = (i: ItemLinha): RespostaItemLinha => {
  const { em, ...resto } = i;
  const base = { ...resto, em: em.toISOString() } as RespostaItemLinha & { vencimento?: Date | string };
  if ("vencimento" in i && i.vencimento instanceof Date) base.vencimento = i.vencimento.toISOString();
  return base as RespostaItemLinha;
};

/**
 * Trabalho no lead (T1.6), montado em /api/crm/v1/atendimento depois da autenticação:
 * `GET /leads`, `GET /rotulos-da-fila`, `GET /leads/:id`, `GET /leads/:id/linha-do-tempo`, `GET /leads/:id/funil`, `POST /leads/:id/notas`,
 * `POST /tarefas/:id/concluir` e `GET /tarefas/minhas-do-dia`. Respostas com dados pessoais saem
 * com `Cache-Control: no-store`; o log registra só o modelo da rota (sem ids nem texto).
 */
export function montarRotasTrabalho(rotas: Router, casos: CasosDeUsoTrabalho, relogio: Relogio): void {
  rotas.get("/leads", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaListarLeads, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { limite, deslocamento, ...filtroApi } = consulta.valor;
    const filtro = Object.fromEntries(Object.entries(filtroApi).filter(([, v]) => v !== undefined));
    const r = await casos.leads.listar(atorDe(res), filtro, { limite, deslocamento }, relogio.agora());
    if (!r.ok) return next(r.erro);
    const resposta: RespostaListaLeads = { itens: r.valor.itens.map(paraLeadResumo), total: r.valor.total, limite, deslocamento };
    res.json(resposta);
  });

  rotas.get("/rotulos-da-fila", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const r = await casos.leads.rotulosDaFila(atorDe(res));
    if (!r.ok) return next(r.erro);
    const resposta: RespostaRotulosDaFila = r.valor;
    res.json(resposta);
  });

  rotas.get("/leads/:id", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.leads.ficha(params.valor.id as Id, atorDe(res), { requestId: requestIdDe(res) }, relogio.agora());
    if (!r.ok) return next(r.erro);
    res.json(paraFicha(r.valor));
  });

  rotas.get("/leads/:id/linha-do-tempo", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.linha.do(params.valor.id as Id, atorDe(res));
    if (!r.ok) return next(r.erro);
    const resposta: RespostaLinhaDoTempo = { leadId: params.valor.id, itens: r.valor.map(paraItemLinha) };
    res.json(resposta);
  });

  rotas.get("/leads/:id/funil", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const r = await casos.leads.funilDoLead(params.valor.id as Id, atorDe(res));
    if (!r.ok) return next(r.erro);
    res.json(paraFunil(r.valor));
  });

  rotas.post("/leads/:id/notas", marcarRota, soQuemTrabalhaLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoAdicionarNota, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.notas.adicionar(params.valor.id as Id, corpo.valor.texto, atorDe(res), { requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    const resposta: RespostaNota = { ...r.valor, criadoEm: r.valor.criadoEm.toISOString() };
    res.status(201).json(resposta);
  });

  // Entrega ao parceiro (plano 006, Tarefa C): só comprador de parceiro, aberto e ainda não entregue.
  rotas.post("/leads/:id/entregar", marcarRota, soQuemTrabalhaLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsLead, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoEntregarLead, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await casos.entrega.entregar(params.valor.id as Id, atorDe(res), {
      acompanharEm: new Date(corpo.valor.acompanharEm),
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.json({
      id: r.valor.lead.id,
      entregueEm: r.valor.lead.entregueEm?.toISOString() ?? null,
      entreguePorId: r.valor.lead.entreguePorId,
    });
  });

  rotas.post("/tarefas/:id/concluir", marcarRota, soQuemTrabalhaLeads, async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsTarefa, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoConcluirTarefa, req.body ?? {});
    if (!corpo.ok) return next(corpo.erro);
    const { proxima, encerramento } = corpo.valor;
    const conclusao = proxima
      ? { proxima: { descricao: proxima.descricao, vencimento: new Date(proxima.vencimento), ...(proxima.tipo ? { tipo: proxima.tipo } : {}) } }
      : encerramento
        ? { encerramento: { etapaId: encerramento.etapaId as Id, ...(encerramento.motivo !== undefined ? { motivo: encerramento.motivo } : {}) } }
        : {};
    const r = await casos.tarefas.concluir(params.valor.id as Id, conclusao, atorDe(res), { requestId: requestIdDe(res) });
    if (!r.ok) return next(r.erro);
    const resposta: RespostaConclusaoTarefa = {
      concluida: paraTarefa(r.valor.concluida),
      proxima: r.valor.proxima ? paraTarefa(r.valor.proxima) : null,
    };
    res.json(resposta);
  });

  rotas.get("/tarefas/minhas-do-dia", marcarRota, soQuemTrabalhaLeads, semCache, async (req, res, next) => {
    const consulta = analisar(consultaMinhasTarefas, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { limite, deslocamento } = consulta.valor;
    const r = await casos.tarefas.minhasDoDia(atorDe(res), relogio.agora(), { limite, deslocamento });
    if (!r.ok) return next(r.erro);
    const resposta: RespostaMinhasTarefas = {
      itens: r.valor.itens.map((i) => ({ tarefa: paraTarefaResumo(i.tarefa), lead: i.lead })),
      total: r.valor.total,
      limite,
      deslocamento,
    };
    res.json(resposta);
  });

  /**
   * Contatos por jornada (plano 004, Tarefa G): a busca vai no CORPO do POST (D8), nunca na URL.
   * Mesmo escopo da fila; a jornada fora do escopo do ator responde 403, e a resposta não sai do cache.
   */
  rotas.post("/contatos/busca", marcarRota, soQuemVeLeads, semCache, async (req, res, next) => {
    const corpo = analisar(consultaContatos, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const { jornada, busca, contaId, frente, incluirQueroIndicar, etapaCategoria, responsavelId, pagina } = corpo.valor;
    const { situacaoAvaliacao, contaDirecionadaId } = corpo.valor;
    const consulta: ConsultaDeContatos = {
      jornada,
      pagina,
      ...(busca !== undefined ? { busca } : {}),
      ...(contaId !== undefined ? { contaId: contaId as Id } : {}),
      ...(frente !== undefined ? { frente } : {}),
      ...(incluirQueroIndicar !== undefined ? { incluirQueroIndicar } : {}),
      ...(etapaCategoria !== undefined ? { etapaCategoria } : {}),
      ...(responsavelId !== undefined ? { responsavelId: responsavelId as Id } : {}),
      ...(situacaoAvaliacao !== undefined ? { situacaoAvaliacao } : {}),
      ...(contaDirecionadaId !== undefined ? { contaDirecionadaId: contaDirecionadaId as Id } : {}),
    };
    const r = await casos.contatos.buscar(atorDe(res), consulta);
    if (!r.ok) return next(r.erro);
    const resposta: RespostaContatos = {
      itens: r.valor.itens.map(paraItemContato),
      total: r.valor.total,
      pagina: r.valor.pagina,
    };
    res.json(resposta);
  });
}
