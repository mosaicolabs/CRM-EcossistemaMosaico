import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import type { CategoriaBase, Lead } from "../../src/modules/atendimento/index.js";
import { PoliticaPortal, type SessaoDoPortal } from "../../src/modules/parceiros/index.js";
import { Portal } from "../../src/modules/parceiros/casos-de-uso/acoes-portal.js";
import { criarMundoAtendimento, INICIO, REQUEST_ID } from "../atendimento/mundo.js";

// Plano 006, Tarefa C: ações do parceiro (mover etapa e registrar venda), na mesma unidade de
// trabalho. Em memória: o mundo do atendimento com o módulo `vendas` ligado por porta.

const DIA_MS = 24 * 60 * 60 * 1000;
const ACOMPANHAR_EM = new Date(INICIO.getTime() + 3 * DIA_MS);

type Sessao = SessaoDoPortal & { contaPortalId: Id };

async function cenario() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const seed = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!seed.ok) throw new Error(seed.erro.mensagem);
  const contaA = m.novaConta();
  const contaB = m.novaConta();
  m.contas.definirNivel(contaA, "3_STATUS");
  m.contas.definirNivel(contaB, "3_STATUS");
  const funil = await m.funisRepo.buscarFunilPadrao();
  if (!funil) throw new Error("sem funil padrão");
  const etapa = (categoria: CategoriaBase) => {
    const e = funil.etapas.find((x) => x.categoriaBase === categoria);
    if (!e) throw new Error(`sem etapa ${categoria}`);
    return e;
  };
  const portal = new Portal({ uow: m.uow, etapas: m.etapas, registrarVenda: m.registrarVenda });
  const sessaoDe = (contaId: Id, nivel: Sessao["nivel"] = "3_STATUS"): Sessao => ({
    contaId,
    contaPortalId: novoId(),
    nivel,
  });
  /** Lead de comprador da conta, já entregue pelo CEO (o parceiro só age sobre o entregue). */
  async function leadEntregue(contaId: Id): Promise<Lead> {
    const lead = await m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId });
    const r = await m.entrega.entregar(lead.id, ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    if (!r.ok) throw new Error(r.erro.mensagem);
    return r.valor.lead;
  }
  return { m, ceo, contaA, contaB, portal, sessaoDe, leadEntregue, etapa };
}

describe("parceiros.acoes_portal", () => {
  it("venda_portal_exige_valor", async () => {
    const c = await cenario();
    const sessao = c.sessaoDe(c.contaA);
    const lead = await c.leadEntregue(c.contaA);
    const etapaAntes = lead.etapaId;

    const semValor = await c.portal.registrarVenda(sessao, lead.id, {
      etapaGanhoId: c.etapa("GANHO").id,
      valorCentavos: 0,
      requestId: REQUEST_ID,
    });
    expect(semValor.ok).toBe(false);
    if (!semValor.ok) expect(semValor.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { motivo: "VENDA_EXIGE_VALOR" } });

    const movendoSemValor = await c.portal.moverEtapa(sessao, lead.id, c.etapa("GANHO").id, { requestId: REQUEST_ID });
    expect(movendoSemValor.ok).toBe(false);
    if (!movendoSemValor.ok) expect(movendoSemValor.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { motivo: "VENDA_EXIGE_VALOR" } });

    // Nada muda: nem a etapa, nem venda.
    expect((await c.m.funisRepo.buscarLead(lead.id))?.etapaId).toBe(etapaAntes);
    expect(c.m.vendasRepo.doLead(lead.id)).toEqual([]);
  });

  it("proposta_nao_conta_como_venda", async () => {
    const c = await cenario();
    const sessao = c.sessaoDe(c.contaA);
    const lead = await c.leadEntregue(c.contaA);

    const proposta = await c.portal.moverEtapa(sessao, lead.id, c.etapa("EM_ANDAMENTO").id, { requestId: REQUEST_ID });
    expect(proposta.ok).toBe(true);
    expect(c.m.vendasRepo.doLead(lead.id)).toEqual([]);

    const ganho = await c.portal.registrarVenda(sessao, lead.id, {
      etapaGanhoId: c.etapa("GANHO").id,
      valorCentavos: 180_000,
      requestId: REQUEST_ID,
    });
    expect(ganho.ok).toBe(true);
    const vendas = c.m.vendasRepo.doLead(lead.id);
    expect(vendas).toHaveLength(1);
    expect(vendas[0]).toMatchObject({ origem: "PORTAL", estado: "REGISTRADA", valorCentavos: 180_000, contaId: c.contaA });
    expect(c.m.outbox.eventos.filter((e) => e.tipo === "VendaRegistrada")).toHaveLength(1);
  });

  it("parceiro_A_movendo_lead_de_B_recebe_nao_encontrado", async () => {
    const c = await cenario();
    const leadDeB = await c.leadEntregue(c.contaB);
    const r = await c.portal.moverEtapa(c.sessaoDe(c.contaA), leadDeB.id, c.etapa("EM_ANDAMENTO").id, { requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatchObject({ codigo: "NAO_ENCONTRADO" });
    expect((await c.m.funisRepo.buscarLead(leadDeB.id))?.etapaId).toBe(leadDeB.etapaId);
  });

  it("parceiro_nao_ve_lead_nao_entregue", async () => {
    const c = await cenario();
    const naoEntregue = await c.m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId: c.contaA });
    const r = await c.portal.moverEtapa(c.sessaoDe(c.contaA), naoEntregue.id, c.etapa("EM_ANDAMENTO").id, { requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatchObject({ codigo: "NAO_ENCONTRADO" });
  });

  it("parceiro_nao_reabre_lead_encerrado", async () => {
    const c = await cenario();
    const lead = await c.leadEntregue(c.contaA);
    const fechou = await c.m.etapas.corrigirPeloGestor(lead.id, c.etapa("GANHO").id, c.ceo, {
      motivoCorrecao: "Venda fechada fora do portal",
      requestId: REQUEST_ID,
    });
    expect(fechou.ok).toBe(true);

    const reabrir = await c.portal.moverEtapa(c.sessaoDe(c.contaA), lead.id, c.etapa("EM_ANDAMENTO").id, { requestId: REQUEST_ID });
    expect(reabrir.ok).toBe(false);
    if (!reabrir.ok) expect(reabrir.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "LEAD_ENCERRADO" } });
  });

  it("rebaixar_de_nivel3_devolve_controle_a_mosaico", async () => {
    const c = await cenario();
    const atendente = await c.m.acesso.semear({ perfil: "ATENDENTE" });
    const lead = await c.m.novoLeadDeTeste({
      jornada: "COMPRADOR_PARCEIRO",
      contaId: c.contaA,
      responsavelId: atendente.id,
    });
    const entregue = await c.m.entrega.entregar(lead.id, atendente, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(entregue.ok).toBe(true);
    const andamento = c.etapa("EM_ANDAMENTO");

    // Nível 3: a Mosaico não move, o parceiro move.
    const antes = await c.m.etapas.mover(lead.id, andamento.id, atendente, undefined, { requestId: REQUEST_ID });
    expect(antes.ok).toBe(false);

    // O CEO rebaixa a conta para o nível 2: a Mosaico volta a mover; o portal responde 403.
    c.m.contas.definirNivel(c.contaA, "2_LISTA");
    const depois = await c.m.etapas.mover(lead.id, andamento.id, atendente, undefined, { requestId: REQUEST_ID });
    expect(depois.ok).toBe(true);
    const negado = PoliticaPortal.permitir({ contaId: c.contaA, nivel: "2_LISTA" }, "mover_etapa");
    expect(negado).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
  });

  it("nivel1e2_portal_nao_move_nem_registra_venda", async () => {
    // Parte do portal (a parte da Mosaico está em `entrega.test.ts`): 403 nos níveis 1 e 2.
    for (const nivel of ["1_AGREGADO", "2_LISTA"] as const) {
      expect(PoliticaPortal.permitir({ contaId: novoId(), nivel }, "mover_etapa")).toMatchObject({
        ok: false,
        erro: { codigo: "SEM_PERMISSAO" },
      });
      expect(PoliticaPortal.permitir({ contaId: novoId(), nivel }, "registrar_venda")).toMatchObject({
        ok: false,
        erro: { codigo: "SEM_PERMISSAO" },
      });
    }
  });
});
