/**
 * Liberação manual no Sistema Comercial (plano 005, Tarefa D; Review Focus 2 e 5). Testes em memória
 * com a leitura real do `atendimento`. A observação é texto livre: nunca vai para auditoria, evento
 * nem envelope de erro. EXEMPLO FICTÍCIO: nomes e textos de teste, sem dado real.
 */
import type { Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { REQUEST_ID, criarMundoAfiliados, usuarioDe, type MundoAfiliados } from "./mundo.js";

const OBSERVACAO = "Conta criada no Sistema Comercial, observação EXEMPLO FICTÍCIO";

/** Mundo com um lead AFILIADO aprovado (aguardando liberação) e uma conta de parceiro. */
async function aprovado() {
  const mundo = criarMundoAfiliados();
  const ceo = await usuarioDe(mundo, "CEO");
  const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
  const lead = await mundo.novoLead("AFILIADO");
  const aberta = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
  if (!aberta.ok) throw new Error(aberta.erro.mensagem);
  const parceira = mundo.contas.adicionarParceira();
  const decidida = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID);
  if (!decidida.ok) throw new Error(decidida.erro.mensagem);
  return { mundo, ceo, gestor, lead, parceira, avaliacaoId: aberta.valor.id };
}

const liberacoesDe = (mundo: MundoAfiliados, avaliacaoId: Id) =>
  [...mundo.repo.liberacoes.values()].filter((l) => l.avaliacaoId === avaliacaoId);

describe("liberacao (Tarefa D)", () => {
  it("so_admin_confirma", async () => {
    const { mundo, lead } = await aprovado();
    for (const perfil of ["GESTOR_AFILIADOS", "ATENDENTE", "GESTOR_PARCEIRO"] as const) {
      const ator = await usuarioDe(mundo, perfil, perfil === "GESTOR_PARCEIRO" ? { contas: [] } : {});
      const r = await mundo.liberacoes.confirmarLiberacao(lead.id, ator, null, REQUEST_ID);
      expect(r).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    }
    expect(mundo.sistemaComercial.chamadas).toHaveLength(0);
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("APROVADO_AGUARDANDO_LIBERACAO");
  });

  it("liberacao_auditada", async () => {
    const { mundo, ceo, lead, avaliacaoId } = await aprovado();
    const r = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, OBSERVACAO, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.estado).toBe("LIBERADO");

    const trilha = mundo.m.acesso.auditoria.registros.filter((x) => x.acao === "AFILIADO_LIBERADO");
    expect(trilha).toHaveLength(1);
    expect(trilha[0]).toMatchObject({ atorId: ceo.id, alvoTipo: "avaliacao", alvoId: avaliacaoId, requestId: REQUEST_ID });
    // Só ids e enums nos metadados.
    expect(Object.keys(trilha[0]!.metadados)).not.toContain("observacao");
  });

  it("liberacao_grava_quem_quando_e_observacao", async () => {
    const { mundo, ceo, lead, avaliacaoId } = await aprovado();
    const r = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, `  ${OBSERVACAO}  `, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    const [liberacao] = liberacoesDe(mundo, avaliacaoId);
    expect(liberacao).toMatchObject({ avaliacaoId, confirmadaPor: ceo.id, observacao: OBSERVACAO });
    expect(liberacao!.confirmadaEm).toEqual(mundo.m.acesso.relogio.agora());
  });

  it("liberacao_sem_observacao_grava_nulo", async () => {
    const { mundo, ceo, lead, avaliacaoId } = await aprovado();
    await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, undefined, REQUEST_ID);
    const [liberacao] = liberacoesDe(mundo, avaliacaoId);
    expect(liberacao?.observacao).toBeNull();
  });

  it("observacao_nao_vai_a_auditoria_nem_ao_envelope_de_erro", async () => {
    const { mundo, ceo, lead } = await aprovado();
    const r = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, OBSERVACAO, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(JSON.stringify(mundo.m.acesso.auditoria.registros)).not.toContain(OBSERVACAO);
    expect(JSON.stringify(mundo.outbox.eventos)).not.toContain(OBSERVACAO);

    const duas = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, OBSERVACAO, REQUEST_ID);
    expect(JSON.stringify(duas)).not.toContain(OBSERVACAO);
  });

  it("liberar_sem_aprovacao_falha", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
    const lead = await mundo.novoLead("AFILIADO");
    const aberta = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);

    // Em avaliação: ainda não foi aprovada.
    const emAvaliacao = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, null, REQUEST_ID);
    expect(emAvaliacao).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "LIBERAR_SEM_APROVACAO" } } });

    // Recusado: também não libera.
    await mundo.decisoes.decidir(lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    const recusado = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, null, REQUEST_ID);
    expect(recusado).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "LIBERAR_SEM_APROVACAO" } } });

    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("RECUSADO");
    expect(liberacoesDe(mundo, aberta.valor.id)).toHaveLength(0);
    expect(mundo.sistemaComercial.chamadas).toHaveLength(0);
    expect(mundo.m.acesso.auditoria.registros.some((x) => x.acao === "AFILIADO_LIBERADO")).toBe(false);
  });

  it("liberar_duas_vezes_da_conflito", async () => {
    const { mundo, ceo, lead, avaliacaoId } = await aprovado();
    const primeira = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, null, REQUEST_ID);
    expect(primeira.ok).toBe(true);
    const segunda = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, null, REQUEST_ID);
    expect(segunda).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "LIBERACAO_JA_CONFIRMADA" } } });

    expect(liberacoesDe(mundo, avaliacaoId)).toHaveLength(1);
    expect(mundo.sistemaComercial.chamadas).toHaveLength(1);
    expect(mundo.m.acesso.auditoria.registros.filter((x) => x.acao === "AFILIADO_LIBERADO")).toHaveLength(1);
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("LIBERADO");
  });

  it("liberacao_chama_o_sistema_comercial_so_com_ids_e_direcionamento", async () => {
    const { mundo, ceo, lead, avaliacaoId, parceira } = await aprovado();
    await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, OBSERVACAO, REQUEST_ID);
    expect(mundo.sistemaComercial.chamadas).toEqual([{ avaliacaoId, leadId: lead.id, contaIds: [parceira] }]);
    expect(JSON.stringify(mundo.sistemaComercial.chamadas)).not.toContain(OBSERVACAO);
  });

  it("observacao_longa_falha_sem_gravar", async () => {
    const { mundo, ceo, lead, avaliacaoId } = await aprovado();
    const r = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, "x".repeat(1001), REQUEST_ID);
    expect(r).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO", detalhes: { campo: "observacao" } } });
    expect(liberacoesDe(mundo, avaliacaoId)).toHaveLength(0);
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("APROVADO_AGUARDANDO_LIBERACAO");
  });

  it("lead_de_outra_jornada_ou_sem_avaliacao", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const empresa = await mundo.novoLead("EMPRESA");
    const r1 = await mundo.liberacoes.confirmarLiberacao(empresa.id, ceo, null, REQUEST_ID);
    expect(r1).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_SO_PARA_AFILIADO" } } });

    const semAvaliacao = await mundo.novoLead("AFILIADO");
    const r2 = await mundo.liberacoes.confirmarLiberacao(semAvaliacao.id, ceo, null, REQUEST_ID);
    expect(r2).toMatchObject({ ok: false, erro: { codigo: "NAO_ENCONTRADO" } });
    expect(mundo.sistemaComercial.chamadas).toHaveLength(0);
  });
});
