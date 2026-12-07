/**
 * Avaliação de lead AFILIADO (plano 005, D2 e Review Focus 1). Testes em memória com a leitura real
 * do `atendimento`. EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */
import { novoId } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { transicaoPermitida } from "../../src/modules/afiliados/index.js";
import { criarMundoAfiliados, REQUEST_ID, usuarioDe } from "./mundo.js";

describe("avaliacao", () => {
  it("avaliacao_so_para_lead_afiliado", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const criterio = await mundo.criterios.salvar(ceo, { nome: "Critério de teste", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error("setup");

    for (const jornada of ["EMPRESA", "COMPRADOR_PARCEIRO"] as const) {
      const lead = await mundo.novoLead(jornada);
      const abrir = await mundo.avaliacao.abrir(ceo, lead.id, REQUEST_ID);
      expect(abrir).toMatchObject({
        ok: false,
        erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_SO_PARA_AFILIADO" } },
      });
      const marcar = await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", ceo);
      expect(marcar).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_SO_PARA_AFILIADO" } } });
      const obter = await mundo.avaliacao.obter(ceo, lead.id);
      expect(obter).toEqual({ ok: true, valor: null });
    }
    expect(mundo.repo.avaliacoes.size).toBe(0);
  });

  it("atendente_nao_avalia", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const atendente = await usuarioDe(mundo, "ATENDENTE");
    const lead = await mundo.novoLead("AFILIADO");
    const aberta = await mundo.avaliacao.abrir(ceo, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error("setup");

    expect(await mundo.avaliacao.abrir(atendente, lead.id, REQUEST_ID)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(await mundo.avaliacao.obter(atendente, lead.id)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    const criterio = await mundo.criterios.salvar(ceo, { nome: "Critério", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error("setup");
    expect(await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", atendente)).toMatchObject({
      ok: false,
      erro: { codigo: "SEM_PERMISSAO" },
    });
  });

  it("gestor_parceiro_nao_avalia", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const parceiro = await usuarioDe(mundo, "GESTOR_PARCEIRO", { contas: [novoId()] });
    const lead = await mundo.novoLead("AFILIADO");
    expect(await mundo.avaliacao.abrir(parceiro, lead.id, REQUEST_ID)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(await mundo.avaliacao.abrir(ceo, lead.id, REQUEST_ID)).toMatchObject({ ok: true });
  });

  it("lead_fora_do_alcance_responde_nao_encontrado", async () => {
    const mundo = criarMundoAfiliados();
    const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
    // Lead de outra jornada: o gestor de afiliados só enxerga AFILIADO.
    const comprador = await mundo.novoLead("COMPRADOR_PARCEIRO");
    const deOutra = await mundo.avaliacao.abrir(gestor, comprador.id, REQUEST_ID);
    // Id que não existe: a resposta tem de ser idêntica (não revela que o outro existe).
    const inexistente = await mundo.avaliacao.abrir(gestor, novoId(), REQUEST_ID);
    expect(deOutra).toEqual({ ok: false, erro: { codigo: "NAO_ENCONTRADO", mensagem: "Lead não encontrado." } });
    expect(inexistente).toEqual(deOutra);
    expect(mundo.repo.avaliacoes.size).toBe(0);
  });

  it("abrir_avaliacao_e_idempotente", async () => {
    const mundo = criarMundoAfiliados();
    const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
    const lead = await mundo.novoLead("AFILIADO");
    const primeira = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    const segunda = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!primeira.ok || !segunda.ok) throw new Error("setup");
    expect(segunda.valor.id).toBe(primeira.valor.id);
    expect(segunda.valor.estado).toBe("EM_AVALIACAO");
    expect(mundo.repo.avaliacoes.size).toBe(1);
    // Uma transição só: a da criação (de nada para EM_AVALIACAO), gravada com quem abriu.
    expect(segunda.valor.historico).toEqual([
      expect.objectContaining({ de: null, para: "EM_AVALIACAO", atorId: gestor.id }),
    ]);
  });

  it("marcar_em_avaliacao_encerrada_falha", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const criterio = await mundo.criterios.salvar(ceo, { nome: "Critério", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error("setup");
    const lead = await mundo.novoLead("AFILIADO");
    const aberta = await mundo.avaliacao.abrir(ceo, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error("setup");

    // A decisão (aprovar, recusar) é de tarefa posterior: aqui o estado é trocado direto no repositório.
    for (const estado of ["APROVADO_AGUARDANDO_LIBERACAO", "RECUSADO", "LIBERADO"] as const) {
      const registro = mundo.repo.avaliacoes.get(aberta.valor.id);
      if (!registro) throw new Error("setup");
      mundo.repo.avaliacoes.set(registro.id, { ...registro, estado });
      const r = await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", ceo);
      expect(r).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_ENCERRADA" } } });
    }
    // Pedido de complemento ainda deixa marcar.
    const registro = mundo.repo.avaliacoes.get(aberta.valor.id);
    if (!registro) throw new Error("setup");
    mundo.repo.avaliacoes.set(registro.id, { ...registro, estado: "COMPLEMENTO_PEDIDO" });
    expect((await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", ceo)).ok).toBe(true);
  });

  it("marcar_valida_observacao_e_remarca_sem_duplicar", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const criterio = await mundo.criterios.salvar(ceo, { nome: "Critério", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error("setup");
    const lead = await mundo.novoLead("AFILIADO");
    await mundo.avaliacao.abrir(ceo, lead.id, REQUEST_ID);

    const longa = await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "NAO_ATENDE", ceo, "x".repeat(501));
    expect(longa).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });

    await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "ATENDE", ceo, "primeira");
    const remarcada = await mundo.avaliacao.marcar(lead.id, criterio.valor.id, "NAO_SE_APLICA", ceo);
    if (!remarcada.ok) throw new Error("setup");
    expect(remarcada.valor.marcacoes).toEqual([
      expect.objectContaining({ criterioId: criterio.valor.id, valor: "NAO_SE_APLICA", observacao: null }),
    ]);
    expect(mundo.repo.marcacoes.size).toBe(1);
  });

  it("transicao_permitida_segue_a_regra_d2_e_d15", () => {
    expect(transicaoPermitida(null, "EM_AVALIACAO")).toBe(true);
    expect(transicaoPermitida(null, "RECUSADO")).toBe(false);
    expect(transicaoPermitida("EM_AVALIACAO", "COMPLEMENTO_PEDIDO")).toBe(true);
    expect(transicaoPermitida("COMPLEMENTO_PEDIDO", "EM_AVALIACAO")).toBe(true);
    expect(transicaoPermitida("COMPLEMENTO_PEDIDO", "RECUSADO")).toBe(false);
    expect(transicaoPermitida("APROVADO_AGUARDANDO_LIBERACAO", "LIBERADO")).toBe(true);
    expect(transicaoPermitida("APROVADO_AGUARDANDO_LIBERACAO", "EM_AVALIACAO")).toBe(true);
    expect(transicaoPermitida("RECUSADO", "EM_AVALIACAO")).toBe(true);
    expect(transicaoPermitida("LIBERADO", "EM_AVALIACAO")).toBe(false);
  });
});
