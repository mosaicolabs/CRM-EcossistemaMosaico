import { describe, expect, it } from "vitest";
import { novaTarefa, type CategoriaBase, type DependenciasAtendimento, type Lead } from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento, INICIO, REQUEST_ID } from "./mundo.js";

// Plano 006, Tarefa C: entrega ao parceiro, controle da etapa (D10) e correção do gestor (D11).
// Tudo em memória: o mundo do atendimento com o módulo `vendas` ligado por porta.

const DIA_MS = 24 * 60 * 60 * 1000;
const ACOMPANHAR_EM = new Date(INICIO.getTime() + 3 * DIA_MS);

async function cenario(nivel: "1_AGREGADO" | "2_LISTA" | "3_STATUS" = "3_STATUS") {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const seed = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!seed.ok) throw new Error(seed.erro.mensagem);
  const conta = m.novaConta();
  m.contas.definirNivel(conta, nivel);
  const funil = await m.funisRepo.buscarFunilPadrao();
  if (!funil) throw new Error("sem funil padrão");
  const etapa = (categoria: CategoriaBase) => {
    const e = funil.etapas.find((x) => x.categoriaBase === categoria);
    if (!e) throw new Error(`sem etapa ${categoria}`);
    return e;
  };
  return { m, ceo, conta, etapa };
}

/** Entrega com o CEO e devolve o lead já entregue (a etapa de entrada não muda). */
async function leadEntregue(c: Awaited<ReturnType<typeof cenario>>): Promise<Lead> {
  const lead = await c.m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId: c.conta });
  const r = await c.m.entrega.entregar(lead.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
  if (!r.ok) throw new Error(r.erro.mensagem);
  return r.valor.lead;
}

describe("atendimento.entrega", () => {
  it("apos_entrega_atendente_nao_move_etapa_nivel3", async () => {
    const c = await cenario("3_STATUS");
    const atendente = await c.m.acesso.semear({ perfil: "ATENDENTE" });
    const lead = await c.m.novoLeadDeTeste({
      jornada: "COMPRADOR_PARCEIRO",
      contaId: c.conta,
      responsavelId: atendente.id,
    });
    // O atendente responsável pode entregar; depois da entrega, no nível 3, ele não move mais.
    const entregue = await c.m.entrega.entregar(lead.id, atendente, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(entregue.ok).toBe(true);

    const andamento = c.etapa("EM_ANDAMENTO");
    const r = await c.m.etapas.mover(lead.id, andamento.id, atendente, undefined, { requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatchObject({ codigo: "SEM_PERMISSAO", detalhes: { motivo: "LEAD_COM_PARCEIRO" } });

    // O CEO também não move pelo fluxo comum: a correção é do gestor, com motivo.
    const porCeo = await c.m.etapas.mover(lead.id, andamento.id, c.ceo, undefined, { requestId: REQUEST_ID });
    expect(porCeo.ok).toBe(false);
    if (!porCeo.ok) expect(porCeo.erro).toMatchObject({ codigo: "SEM_PERMISSAO", detalhes: { motivo: "LEAD_COM_PARCEIRO" } });
  });

  it("gestor_corrige_com_motivo_auditado", async () => {
    const c = await cenario("3_STATUS");
    const lead = await leadEntregue(c);
    const andamento = c.etapa("EM_ANDAMENTO");

    const semMotivo = await c.m.etapas.corrigirPeloGestor(lead.id, andamento.id, c.ceo, {
      motivoCorrecao: "   ",
      requestId: REQUEST_ID,
    });
    expect(semMotivo.ok).toBe(false);
    if (!semMotivo.ok) expect(semMotivo.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "motivoCorrecao" } });

    const MOTIVO = "Correção combinada com o parceiro XYZ-123";
    const r = await c.m.etapas.corrigirPeloGestor(lead.id, andamento.id, c.ceo, {
      motivoCorrecao: MOTIVO,
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.valor.etapa.id).toBe(andamento.id);

    const auditoria = c.m.acesso.auditoria.registros.filter((a) => a.acao === "lead.etapa.corrigida_pelo_gestor");
    expect(auditoria).toHaveLength(1);
    expect(auditoria[0]).toMatchObject({ atorId: c.ceo.id, alvoId: lead.id });

    // O motivo fica só no movimento: nem na auditoria, nem nos eventos.
    expect(JSON.stringify(c.m.acesso.auditoria.registros)).not.toContain(MOTIVO);
    expect(JSON.stringify(c.m.outbox.eventos)).not.toContain(MOTIVO);
    const movimentos = await c.m.trabalhoRepo.movimentosDoLead(lead.id);
    expect(movimentos.at(-1)).toMatchObject({ correcaoGestor: true, motivoCorrecao: MOTIVO, atorId: c.ceo.id });
  });

  it("tarefa_vira_acompanhamento", async () => {
    const c = await cenario("3_STATUS");
    const lead = await c.m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId: c.conta });
    // Todo lead aberto tem uma próxima ação: a entrega precisa trocá-la.
    const proxima = novaTarefa(
      { leadId: lead.id, tipo: "PROXIMA_ACAO", descricao: "Ligar para o cliente", vencimento: INICIO },
      c.m.relogio,
    );
    await c.m.gravar((tx) => c.m.distribuicaoRepo.salvarTarefa(tx, proxima));

    const r = await c.m.entrega.entregar(lead.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(r.ok).toBe(true);

    const tarefas = await c.m.trabalhoRepo.tarefasDoLead(lead.id);
    const abertas = tarefas.filter((t) => t.estado === "ABERTA");
    expect(abertas).toHaveLength(1);
    expect(abertas[0]).toMatchObject({ tipo: "ACOMPANHAMENTO", vencimento: ACOMPANHAR_EM });
    expect(tarefas.find((t) => t.id === proxima.id)).toMatchObject({ estado: "CANCELADA" });
  });

  it("nivel1e2_mosaico_continua_movendo", async () => {
    for (const nivel of ["1_AGREGADO", "2_LISTA"] as const) {
      const c = await cenario(nivel);
      const atendente = await c.m.acesso.semear({ perfil: "ATENDENTE" });
      const lead = await c.m.novoLeadDeTeste({
        jornada: "COMPRADOR_PARCEIRO",
        contaId: c.conta,
        responsavelId: atendente.id,
      });
      const entregue = await c.m.entrega.entregar(lead.id, atendente, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
      expect(entregue.ok).toBe(true);
      const r = await c.m.etapas.mover(lead.id, c.etapa("EM_ANDAMENTO").id, atendente, undefined, { requestId: REQUEST_ID });
      expect(r.ok, `nível ${nivel}`).toBe(true);
    }
  });

  it("correcao_que_tira_de_ganho_cancela_venda", async () => {
    const c = await cenario("3_STATUS");
    const lead = await leadEntregue(c);
    const ganho = c.etapa("GANHO");
    const andamento = c.etapa("EM_ANDAMENTO");
    const comGanho = await c.m.etapas.corrigirPeloGestor(lead.id, ganho.id, c.ceo, {
      motivoCorrecao: "Fechou com o parceiro",
      requestId: REQUEST_ID,
    });
    expect(comGanho.ok).toBe(true);

    // A venda nasce num registro explícito (no portal, a Tarefa C a registra junto do movimento).
    const registro = await c.m.uow.executar(async (tx) =>
      c.m.registrarVenda.executar(tx, {
        origem: "PORTAL",
        leadId: lead.id,
        contaId: c.conta,
        valorCentavos: 25000,
        registradaPor: { tipo: "CONTA_PORTAL", id: c.conta },
        requestId: REQUEST_ID,
      }),
    );
    expect(registro.ok).toBe(true);

    const MOTIVO = "Cliente desistiu da compra";
    const saiu = await c.m.etapas.corrigirPeloGestor(lead.id, andamento.id, c.ceo, {
      motivoCorrecao: MOTIVO,
      proxima: { descricao: "Retomar contato", vencimento: ACOMPANHAR_EM },
      requestId: REQUEST_ID,
    });
    expect(saiu.ok).toBe(true);

    const vendas = c.m.vendasRepo.doLead(lead.id);
    expect(vendas).toHaveLength(1);
    expect(vendas[0]).toMatchObject({ estado: "CANCELADA", motivoCancelamento: MOTIVO });
  });

  // Revisão final (item 1): a porta `vendas` é obrigatória. Sem ela, a saída de GANHO deixaria a venda
  // ativa para trás. A asserção de tipo quebra a compilação se a porta voltar a ser opcional.
  it("vendas_e_porta_obrigatoria_do_atendimento", () => {
    type VendasEhObrigatoria = undefined extends DependenciasAtendimento["vendas"] ? false : true;
    const obrigatoria: VendasEhObrigatoria = true;
    expect(obrigatoria).toBe(true);
  });

  // Revisão final (item 2): "venda só existe com registro explícito". A correção do gestor para GANHO
  // muda a etapa, mas não cria venda nesta fase (origem GESTOR fica para a Fase 7). Não mudar sem decisão.
  it("correcao_do_gestor_para_ganho_nao_cria_venda", async () => {
    const c = await cenario("3_STATUS");
    const lead = await leadEntregue(c);
    const ganho = c.etapa("GANHO");
    const r = await c.m.etapas.corrigirPeloGestor(lead.id, ganho.id, c.ceo, {
      motivoCorrecao: "Fechou com o parceiro",
      requestId: REQUEST_ID,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.valor.etapa.id).toBe(ganho.id);
    expect(c.m.vendasRepo.doLead(lead.id)).toHaveLength(0);
  });

  it("entregar_so_comprador_parceiro_aberto", async () => {
    const c = await cenario("3_STATUS");
    const empresa = await c.m.novoLeadDeTeste({ jornada: "EMPRESA", contaId: c.conta });
    const deEmpresa = await c.m.entrega.entregar(empresa.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(deEmpresa.ok).toBe(false);
    if (!deEmpresa.ok) expect(deEmpresa.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "JORNADA_SEM_ENTREGA" } });

    const lead = await c.m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId: c.conta });
    const primeira = await c.m.entrega.entregar(lead.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(primeira.ok).toBe(true);
    const segunda = await c.m.entrega.entregar(lead.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(segunda.ok).toBe(false);
    if (!segunda.ok) expect(segunda.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "LEAD_JA_ENTREGUE" } });
  });

  it("ficha_expoe_entrega_e_controle_da_etapa", async () => {
    const c = await cenario("3_STATUS");
    const lead = await c.m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO", contaId: c.conta });
    const CTX = { requestId: REQUEST_ID };

    const antes = await c.m.leads.ficha(lead.id, c.ceo, CTX, c.m.relogio.agora());
    expect(antes.ok).toBe(true);
    if (antes.ok) expect(antes.valor).toMatchObject({ entregueEm: null, controleEtapa: "MOSAICO" });

    const entrega = await c.m.entrega.entregar(lead.id, c.ceo, { acompanharEm: ACOMPANHAR_EM, requestId: REQUEST_ID });
    expect(entrega.ok).toBe(true);

    // Entregue no nível 3: o controle da etapa é do parceiro, e a ficha diz a data da entrega.
    const entregue = await c.m.leads.ficha(lead.id, c.ceo, CTX, c.m.relogio.agora());
    expect(entregue.ok).toBe(true);
    if (entregue.ok) {
      expect(entregue.valor.controleEtapa).toBe("PARCEIRO");
      expect(entregue.valor.entregueEm).toBeInstanceOf(Date);
    }

    // D10: rebaixar a conta para o nível 2 devolve o controle à Mosaico já na próxima leitura.
    c.m.contas.definirNivel(c.conta, "2_LISTA");
    const rebaixado = await c.m.leads.ficha(lead.id, c.ceo, CTX, c.m.relogio.agora());
    expect(rebaixado.ok).toBe(true);
    if (rebaixado.ok) expect(rebaixado.valor).toMatchObject({ controleEtapa: "MOSAICO" });
  });
});
