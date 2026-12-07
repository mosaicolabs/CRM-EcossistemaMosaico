import { novoId, RelogioFixo } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { describe, expect, it } from "vitest";
import { AuditoriaEmMemoria } from "../../src/modules/acesso/testes/index.js";
import { CancelarVendaDoLead, RegistrarVenda } from "../../src/modules/vendas/index.js";
import { RepositorioVendasEmMemoria } from "../../src/modules/vendas/testes/index.js";
import { INICIO } from "../atendimento/mundo.js";

// Plano 006, Tarefa C: módulo `vendas` (mínimo). Venda só existe com registro explícito e valor > 0.

function montar() {
  const relogio = new RelogioFixo(INICIO);
  const outbox = new OutboxEmMemoria();
  const uow = new UnidadeDeTrabalhoEmMemoria(outbox);
  const auditoria = new AuditoriaEmMemoria(relogio);
  const repo = new RepositorioVendasEmMemoria();
  const registrar = new RegistrarVenda({ repo, auditoria, outbox, relogio });
  const cancelar = new CancelarVendaDoLead({ repo, auditoria, relogio });
  const dados = () => ({
    origem: "PORTAL" as const,
    leadId: novoId(),
    contaId: novoId(),
    registradaPor: { tipo: "CONTA_PORTAL" as const, id: novoId() },
    requestId: "req-venda-1",
  });
  return { uow, outbox, auditoria, repo, registrar, cancelar, dados };
}

describe("vendas.venda", () => {
  it("venda_exige_valor_positivo_inteiro", async () => {
    const m = montar();
    const d = m.dados();
    for (const valorCentavos of [0, -1, 1.5, Number.NaN]) {
      const r = await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "valorCentavos", motivo: "VENDA_EXIGE_VALOR" } });
    }
    expect(m.repo.doLead(d.leadId)).toEqual([]);
  });

  it("venda_unica_ativa_por_lead", async () => {
    const m = montar();
    const d = m.dados();
    const primeira = await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos: 10_000 }));
    expect(primeira.ok).toBe(true);
    const segunda = await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos: 10_000 }));
    expect(segunda.ok).toBe(false);
    if (!segunda.ok) expect(segunda.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { motivo: "LEAD_JA_NA_ETAPA" } });
    expect(m.repo.doLead(d.leadId)).toHaveLength(1);
  });

  it("venda_registrada_emite_evento_so_com_ids_e_numeros", async () => {
    const m = montar();
    const d = m.dados();
    const r = await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos: 25_000 }));
    expect(r.ok).toBe(true);
    const evento = m.outbox.eventos.find((e) => e.tipo === "VendaRegistrada");
    expect(evento).toBeDefined();
    expect(Object.keys(evento!.dados as object).sort()).toEqual(["contaId", "leadId", "origem", "valorCentavos", "vendaId"]);
    expect(m.auditoria.registros.at(-1)).toMatchObject({ acao: "vendas.venda_registrada", atorId: d.registradaPor.id });
  });

  it("cancelar_venda_libera_o_lead", async () => {
    const m = montar();
    const d = m.dados();
    await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos: 10_000 }));
    await m.uow.executar(async (tx) => {
      await m.cancelar.executar(tx, {
        leadId: d.leadId,
        motivo: "Correção do gestor",
        atorId: d.registradaPor.id,
        requestId: "req-cancelar-1",
      });
      return { ok: true as const, valor: undefined };
    });
    const [venda] = m.repo.doLead(d.leadId);
    expect(venda).toMatchObject({ estado: "CANCELADA", motivoCancelamento: "Correção do gestor" });
    const nova = await m.uow.executar(async (tx) => m.registrar.executar(tx, { ...d, valorCentavos: 12_000 }));
    expect(nova.ok).toBe(true);
  });
});
