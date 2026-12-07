import { Router, type RequestHandler, type Response } from "express";
import {
  analisar,
  consultaListarAvisos,
  consultaVazia,
  paramsAviso,
  respostaAvisoPortalNivel1,
  respostaAvisoPortalNivel23,
  respostaListaAvisosPortalNivel1,
  respostaListaAvisosPortalNivel23,
  consultaFunilPortal,
  consultaLeadsPortal,
  consultaResumoPortal,
  consultaVendasPortal,
  corpoMoverEtapaPortal,
  corpoRegistrarVendaPortal,
  paramsLeadPortal,
  respostaFunilPortal,
  respostaLandingsPortal,
  respostaLeadPortalDetalhe,
  respostaListaLeadsPortal,
  respostaMoverEtapaPortal,
  respostaRegistrarVendaPortal,
  respostaResumoPortal,
  respostaVendasPortal,
} from "@mosaico-crm/contracts";
import type { Id } from "@mosaico-crm/kernel";
import type { Portal, SessaoAgente } from "../casos-de-uso/acoes-portal.js";
import type { ConsultasPortal } from "../casos-de-uso/consultas-portal.js";
import { PoliticaPortal, type AcaoPortal, type SessaoDoPortal } from "../dominio/politica.js";
import {
  cortarAvisoPortal,
  type AvisoParaParceiro,
  type AvisosDoPortal,
} from "../../notificacoes/index.js";

/**
 * Rotas do parceiro, montadas em `/api/portal/v1` DEPOIS do `autenticarPortal` (a sessão já está em
 * `res.locals["sessaoPortal"]`, lida do banco do CRM). A política decide antes de validar a entrada:
 * quem não tem o nível não aprende o contrato. A saída passa pelo esquema do nível antes do envio
 * (`parse` falha em campo a mais, então nada escapa em silêncio).
 */

const sessaoDe = (res: Response): SessaoDoPortal => res.locals["sessaoPortal"] as SessaoDoPortal;
/** Sessão com a conta do portal que age (as ações gravam quem moveu ou registrou). */
const sessaoAgenteDe = (res: Response): SessaoAgente => res.locals["sessaoPortal"] as SessaoAgente;
const requestIdDe = (res: Response): string => String(res.locals["requestId"]);

/** Ids já validados como UUID pelo contrato: viram `Id` na fronteira (o resto do domínio usa `Id`). */
function comIds<T extends { campanhaId?: string | undefined; nichoId?: string | undefined; contaId?: string | undefined }>(
  pedido: T,
): Omit<T, "campanhaId" | "nichoId" | "contaId"> & { campanhaId?: Id | undefined; nichoId?: Id | undefined; contaId?: Id | undefined } {
  return pedido as Omit<T, "campanhaId" | "nichoId" | "contaId"> & { campanhaId?: Id | undefined; nichoId?: Id | undefined; contaId?: Id | undefined };
}

const marcarRota =
  (modelo: string): RequestHandler =>
  (_req, res, next) => {
    res.locals["rotaModelo"] = modelo;
    next();
  };

/** Permissão antes da validação: a ação do nível é decidida antes de o corpo ser lido. */
const exigirAcao = (acao: AcaoPortal): RequestHandler => (_req, res, next) => {
  const permitido = PoliticaPortal.permitir(sessaoDe(res), acao);
  if (!permitido.ok) return next(permitido.erro);
  next();
};

/** Lista e detalhe de lead só para nível 2 ou 3. */
const exigirVerLeads = exigirAcao("ver_leads");

/** Sessão do portal com a conta de portal (os avisos são dela, não da conta do CRM). */
const sessaoAvisosDe = (res: Response): SessaoDoPortal & { contaPortalId: Id } =>
  res.locals["sessaoPortal"] as SessaoDoPortal & { contaPortalId: Id };

/** Aviso já cortado pelo nível, na forma do contrato (datas em ISO, `leadId` só quando o nível pode ver). */
const paraRespostaAvisoPortal = (a: AvisoParaParceiro) => ({
  id: a.id,
  tipo: a.tipo,
  criadoEm: a.criadoEm.toISOString(),
  lidoEm: a.lidoEm ? a.lidoEm.toISOString() : null,
  ...(a.leadId ? { leadId: a.leadId } : {}),
});

export function criarRotasParceiros(consultas: ConsultasPortal, acoes: Portal, avisos: AvisosDoPortal): Router {
  const rotas = Router();

  rotas.get("/resumo", marcarRota("/api/portal/v1/resumo"), async (req, res, next) => {
    const pedido = analisar(consultaResumoPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.resumo(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaResumoPortal.parse(r.valor));
  });

  rotas.get("/funil", marcarRota("/api/portal/v1/funil"), async (req, res, next) => {
    const pedido = analisar(consultaFunilPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.funil(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaFunilPortal.parse(r.valor));
  });

  rotas.get("/landings", marcarRota("/api/portal/v1/landings"), async (_req, res, next) => {
    const r = await consultas.landings(sessaoDe(res));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaLandingsPortal.parse({ itens: r.valor }));
  });

  rotas.get("/leads", marcarRota("/api/portal/v1/leads"), exigirVerLeads, async (req, res, next) => {
    const pedido = analisar(consultaLeadsPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.listarLeads(sessaoDe(res), comIds(pedido.valor));
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaListaLeadsPortal.parse(r.valor));
  });

  rotas.get("/leads/:id", marcarRota("/api/portal/v1/leads/:id"), exigirVerLeads, async (req, res, next) => {
    const params = analisar(paramsLeadPortal, req.params);
    if (!params.ok) return next(params.erro);
    const r = await consultas.detalheLead(sessaoDe(res), params.valor.id as Id);
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaLeadPortalDetalhe.parse(r.valor));
  });

  // Vendas REGISTRADAS da conta no período (todos os níveis): números e lista, sem dado pessoal.
  rotas.get("/vendas", marcarRota("/api/portal/v1/vendas"), async (req, res, next) => {
    const pedido = analisar(consultaVendasPortal, req.query);
    if (!pedido.ok) return next(pedido.erro);
    const r = await consultas.listarVendas(sessaoDe(res), pedido.valor);
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(respostaVendasPortal.parse(r.valor));
  });

  // Nível 3: mover a etapa de um lead entregue. Ganho não passa por aqui: a venda tem a própria rota.
  rotas.post("/leads/:id/etapa", marcarRota("/api/portal/v1/leads/:id/etapa"), exigirAcao("mover_etapa"), async (req, res, next) => {
    const params = analisar(paramsLeadPortal, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoMoverEtapaPortal, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await acoes.moverEtapa(sessaoAgenteDe(res), params.valor.id as Id, corpo.valor.etapaId as Id, {
      requestId: requestIdDe(res),
      motivoPerda: corpo.valor.motivoPerda,
    });
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(
      respostaMoverEtapaPortal.parse({
        leadId: params.valor.id,
        etapaId: r.valor.etapa.id,
        categoria: r.valor.etapa.categoriaBase,
        estado: r.valor.estado,
      }),
    );
  });

  // Nível 3: registrar a venda (move para a etapa de ganho e cria a venda, na mesma transação).
  rotas.post("/leads/:id/venda", marcarRota("/api/portal/v1/leads/:id/venda"), exigirAcao("registrar_venda"), async (req, res, next) => {
    const params = analisar(paramsLeadPortal, req.params);
    if (!params.ok) return next(params.erro);
    const corpo = analisar(corpoRegistrarVendaPortal, req.body);
    if (!corpo.ok) return next(corpo.erro);
    const r = await acoes.registrarVenda(sessaoAgenteDe(res), params.valor.id as Id, {
      etapaGanhoId: corpo.valor.etapaGanhoId as Id,
      valorCentavos: corpo.valor.valorCentavos,
      requestId: requestIdDe(res),
    });
    if (!r.ok) return next(r.erro);
    res.set("Cache-Control", "no-store");
    res.json(
      respostaRegistrarVendaPortal.parse({
        leadId: params.valor.id,
        vendaId: r.valor.venda.id,
        valorCentavos: r.valor.venda.valorCentavos,
      }),
    );
  });

  // Avisos (Tarefa D): todos os níveis. A conta é a da sessão; o corte por nível vem antes da resposta.
  rotas.get("/avisos", marcarRota("/api/portal/v1/avisos"), async (req, res, next) => {
    const consulta = analisar(consultaListarAvisos, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const { limite, deslocamento, naoLidos } = consulta.valor;
    const sessao = sessaoAvisosDe(res);
    const pagina = await avisos.listar(sessao.contaPortalId, { limite, deslocamento, soNaoLidos: naoLidos === true });
    const itens = pagina.itens.map((a) => paraRespostaAvisoPortal(cortarAvisoPortal(a, sessao.nivel)));
    const esquema = sessao.nivel === "1_AGREGADO" ? respostaListaAvisosPortalNivel1 : respostaListaAvisosPortalNivel23;
    res.set("Cache-Control", "no-store");
    res.json(esquema.parse({ itens, total: pagina.total, naoLidos: pagina.naoLidos, limite, deslocamento }));
  });

  rotas.post("/avisos/:id/lido", marcarRota("/api/portal/v1/avisos/:id/lido"), async (req, res, next) => {
    const consulta = analisar(consultaVazia, req.query);
    if (!consulta.ok) return next(consulta.erro);
    const params = analisar(paramsAviso, req.params);
    if (!params.ok) return next(params.erro);
    const sessao = sessaoAvisosDe(res);
    const r = await avisos.marcarLido(sessao.contaPortalId, params.valor.id as Id);
    if (!r.ok) return next(r.erro);
    const item = paraRespostaAvisoPortal(cortarAvisoPortal(r.valor, sessao.nivel));
    const esquema = sessao.nivel === "1_AGREGADO" ? respostaAvisoPortalNivel1 : respostaAvisoPortalNivel23;
    res.set("Cache-Control", "no-store");
    res.json(esquema.parse(item));
  });

  return rotas;
}
