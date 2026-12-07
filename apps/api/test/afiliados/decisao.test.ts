/**
 * Entrevista, decisão e direcionamento (plano 005, Tarefa C; Review Focus 2 e 4). Testes em memória
 * com a leitura real do `atendimento`. EXEMPLO FICTÍCIO: nomes e textos de teste, sem dado real.
 */
import { novoId, type Id } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { AFILIADO_APROVADO } from "../../src/modules/afiliados/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";
import { criarMundoAfiliados, REQUEST_ID, usuarioDe, type MundoAfiliados } from "./mundo.js";

const REALIZADA_EM = new Date("2026-12-01T15:00:00.000Z");

/** Mundo com CEO, gestor de afiliados, um lead AFILIADO com avaliação aberta e duas contas de parceiro. */
async function cenario() {
  const mundo = criarMundoAfiliados();
  const ceo = await usuarioDe(mundo, "CEO");
  const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
  const lead = await mundo.novoLead("AFILIADO");
  const aberta = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
  if (!aberta.ok) throw new Error(aberta.erro.mensagem);
  const parceiraA = mundo.contas.adicionarParceira();
  const parceiraB = mundo.contas.adicionarParceira();
  return { mundo, ceo, gestor, lead, parceiraA, parceiraB };
}

const eventosAprovado = (mundo: MundoAfiliados) => mundo.outbox.eventos.filter((e) => e.tipo === AFILIADO_APROVADO);

describe("decisao (Tarefa C)", () => {
  it("aprovar_sem_frente_falha", async () => {
    const { mundo, gestor, lead } = await cenario();
    const r = await mundo.decisoes.decidir(lead.id, "APROVAR", [], null, gestor, REQUEST_ID);
    expect(r).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "APROVAR_SEM_FRENTE" } } });
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("EM_AVALIACAO");
    expect(eventosAprovado(mundo)).toHaveLength(0);
  });

  it("recusar_sem_motivo_falha", async () => {
    const { mundo, gestor, lead } = await cenario();
    for (const motivo of [null, "", "   "]) {
      const r = await mundo.decisoes.decidir(lead.id, "RECUSAR", [], motivo, gestor, REQUEST_ID);
      expect(r).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "RECUSAR_SEM_MOTIVO" } } });
    }
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("EM_AVALIACAO");
  });

  it("aprovado_fica_aguardando_liberacao", async () => {
    const { mundo, gestor, lead, parceiraA, parceiraB } = await cenario();
    const r = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA, parceiraB, parceiraA], null, gestor, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.estado).toBe("APROVADO_AGUARDANDO_LIBERACAO");
    expect(r.valor.historico.map((t) => [t.de, t.para])).toEqual([
      [null, "EM_AVALIACAO"],
      ["EM_AVALIACAO", "APROVADO_AGUARDANDO_LIBERACAO"],
    ]);
    expect(r.valor.decisoes).toHaveLength(1);
    expect(r.valor.decisoes[0]).toMatchObject({ tipo: "APROVAR", atorId: gestor.id, motivo: null });
    // Direcionamento: as contas escolhidas, sem repetição.
    expect([...r.valor.decisoes[0]!.contaIds].sort()).toEqual([parceiraA, parceiraB].sort());
  });

  it("afiliado_aprovado_so_com_ids", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    const r = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], "Observação EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    const eventos = eventosAprovado(mundo);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]!.dados).toEqual({ avaliacaoId: r.valor.id, leadId: lead.id, contaIds: [parceiraA] });
    expect(Object.keys(eventos[0]!.dados as object).sort()).toEqual(["avaliacaoId", "contaIds", "leadId"]);
  });

  it("recusar_e_pedir_complemento_nao_emitem_evento", async () => {
    const um = await cenario();
    const recusa = await um.mundo.decisoes.decidir(um.lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", um.gestor, REQUEST_ID);
    expect(recusa).toMatchObject({ ok: true, valor: { estado: "RECUSADO" } });
    expect(eventosAprovado(um.mundo)).toHaveLength(0);

    const dois = await cenario();
    const pedido = await dois.mundo.decisoes.decidir(dois.lead.id, "PEDIR_COMPLEMENTO", [], null, dois.gestor, REQUEST_ID);
    expect(pedido).toMatchObject({ ok: true, valor: { estado: "COMPLEMENTO_PEDIDO" } });
    expect(eventosAprovado(dois.mundo)).toHaveLength(0);
  });

  it("frentes_so_na_aprovacao", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    const r = await mundo.decisoes.decidir(lead.id, "RECUSAR", [parceiraA], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    expect(r).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
  });

  it("frente_precisa_ser_conta_parceiro_ativa", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    const interna = mundo.contas.adicionarInterna();
    for (const frentes of [[interna], [novoId()], [parceiraA, interna]]) {
      const r = await mundo.decisoes.decidir(lead.id, "APROVAR", frentes, null, gestor, REQUEST_ID);
      expect(r).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "FRENTE_NAO_E_PARCEIRO" } } });
    }
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("EM_AVALIACAO");
    expect(eventosAprovado(mundo)).toHaveLength(0);
  });

  it("decidir_duas_vezes_da_conflito_e_um_evento", async () => {
    const { mundo, gestor, ceo, lead, parceiraA } = await cenario();
    const primeira = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID);
    expect(primeira.ok).toBe(true);
    for (const decisao of ["APROVAR", "RECUSAR", "PEDIR_COMPLEMENTO"] as const) {
      const de_novo = await mundo.decisoes.decidir(
        lead.id,
        decisao,
        decisao === "APROVAR" ? [parceiraA] : [],
        decisao === "RECUSAR" ? "Motivo EXEMPLO FICTÍCIO" : null,
        ceo,
        REQUEST_ID,
      );
      expect(de_novo).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_JA_DECIDIDA" } } });
    }
    expect(eventosAprovado(mundo)).toHaveLength(1);
  });

  it("pedir_complemento_volta_para_em_avaliacao_depois", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    const pedido = await mundo.decisoes.decidir(lead.id, "PEDIR_COMPLEMENTO", [], "Falta EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    expect(pedido).toMatchObject({ ok: true, valor: { estado: "COMPLEMENTO_PEDIDO" } });
    // Com o complemento pedido, não se decide sem retomar.
    const cedo = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID);
    expect(cedo).toMatchObject({ ok: false, erro: { detalhes: { motivo: "AVALIACAO_JA_DECIDIDA" } } });

    const retomada = await mundo.reaberturas.retomar(gestor, lead.id, REQUEST_ID);
    if (!retomada.ok) throw new Error(retomada.erro.mensagem);
    expect(retomada.valor.estado).toBe("EM_AVALIACAO");
    expect(retomada.valor.historico.map((t) => t.para)).toEqual(["EM_AVALIACAO", "COMPLEMENTO_PEDIDO", "EM_AVALIACAO"]);
    expect(mundo.m.acesso.auditoria.registros.some((r) => r.acao === "avaliacao_retomada")).toBe(true);

    // Retomar de novo (sem complemento pedido) é conflito.
    expect(await mundo.reaberturas.retomar(gestor, lead.id, REQUEST_ID)).toMatchObject({
      ok: false,
      erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_SEM_COMPLEMENTO" } },
    });
    const aprovada = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID);
    expect(aprovada).toMatchObject({ ok: true, valor: { estado: "APROVADO_AGUARDANDO_LIBERACAO" } });
  });

  it("reabrir_exige_motivo_e_audita", async () => {
    const { mundo, gestor, lead } = await cenario();
    const motivoRecusa = "Recusa EXEMPLO FICTÍCIO com texto livre";
    const recusa = await mundo.decisoes.decidir(lead.id, "RECUSAR", [], motivoRecusa, gestor, REQUEST_ID);
    if (!recusa.ok) throw new Error(recusa.erro.mensagem);

    for (const motivo of ["", "   "]) {
      expect(await mundo.reaberturas.reabrir(gestor, lead.id, motivo, REQUEST_ID)).toMatchObject({
        ok: false,
        erro: { codigo: "VALIDACAO" },
      });
    }
    expect((await mundo.repo.buscarAvaliacaoPorLead(lead.id))?.estado).toBe("RECUSADO");

    const motivoReabertura = "Reabertura EXEMPLO FICTÍCIO com texto livre";
    const reaberta = await mundo.reaberturas.reabrir(gestor, lead.id, motivoReabertura, REQUEST_ID);
    if (!reaberta.ok) throw new Error(reaberta.erro.mensagem);
    expect(reaberta.valor.estado).toBe("EM_AVALIACAO");
    expect(reaberta.valor.decisoes.map((d) => [d.tipo, d.motivo])).toEqual([
      ["RECUSAR", motivoRecusa],
      ["REABRIR", motivoReabertura],
    ]);

    const trilha = mundo.m.acesso.auditoria.registros.find((r) => r.acao === "avaliacao_reaberta");
    expect(trilha).toMatchObject({ atorId: gestor.id, alvoTipo: "avaliacao", alvoId: reaberta.valor.id, requestId: REQUEST_ID });
    const tudo = JSON.stringify(mundo.m.acesso.auditoria.registros);
    expect(tudo).not.toContain(motivoReabertura);
    expect(tudo).not.toContain(motivoRecusa);

    // Só recusado ou aprovado reabre: em avaliação, não.
    expect(await mundo.reaberturas.reabrir(gestor, lead.id, motivoReabertura, REQUEST_ID)).toMatchObject({
      ok: false,
      erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_NAO_REABRE" } },
    });
  });

  it("aprovado_reabre_e_pode_ser_decidido_de_novo", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID);
    const reaberta = await mundo.reaberturas.reabrir(gestor, lead.id, "Motivo EXEMPLO FICTÍCIO", REQUEST_ID);
    expect(reaberta).toMatchObject({ ok: true, valor: { estado: "EM_AVALIACAO" } });
    const recusa = await mundo.decisoes.decidir(lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    expect(recusa).toMatchObject({ ok: true, valor: { estado: "RECUSADO" } });
  });

  it("decisao_nao_move_etapa_do_funil", async () => {
    const { mundo, gestor, lead, parceiraA } = await cenario();
    const antes = await mundo.m.funisRepo.buscarLead(lead.id);
    const eventosAntes = mundo.m.outbox.eventos.length;
    await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID);
    await mundo.reaberturas.reabrir(gestor, lead.id, "Motivo EXEMPLO FICTÍCIO", REQUEST_ID);
    await mundo.decisoes.decidir(lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    const depois = await mundo.m.funisRepo.buscarLead(lead.id);
    expect(depois?.etapaId).toBe(antes?.etapaId);
    // Nenhum evento do atendimento (ex.: EtapaAlterada) e nada além do AfiliadoAprovado no outbox do módulo.
    expect(mundo.m.outbox.eventos.length).toBe(eventosAntes);
    expect(mundo.outbox.eventos.map((e) => e.tipo)).toEqual([AFILIADO_APROVADO]);
  });

  it("quem_nao_avalia_nao_decide_nem_entrevista", async () => {
    const { mundo, lead, parceiraA } = await cenario();
    const atendente = await usuarioDe(mundo, "ATENDENTE");
    const parceiro = await usuarioDe(mundo, "GESTOR_PARCEIRO", { contas: [parceiraA] });
    for (const ator of [atendente, parceiro]) {
      expect(await mundo.decisoes.decidir(lead.id, "APROVAR", [parceiraA], null, ator, REQUEST_ID)).toMatchObject({
        ok: false,
        erro: { codigo: "SEM_PERMISSAO" },
      });
      expect(
        await mundo.entrevistas.registrar(ator, lead.id, { realizadaEm: REALIZADA_EM, anotacoes: "Anotação" }, REQUEST_ID),
      ).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
      expect(await mundo.reaberturas.reabrir(ator, lead.id, "Motivo", REQUEST_ID)).toMatchObject({
        ok: false,
        erro: { codigo: "SEM_PERMISSAO" },
      });
      expect(await mundo.reaberturas.retomar(ator, lead.id, REQUEST_ID)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    }
  });

  it("lead_de_outra_jornada_ou_sem_avaliacao", async () => {
    const { mundo, gestor, ceo, parceiraA } = await cenario();
    const empresa = await mundo.novoLead("EMPRESA");
    expect(await mundo.decisoes.decidir(empresa.id, "APROVAR", [parceiraA], null, ceo, REQUEST_ID)).toMatchObject({
      ok: false,
      erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_SO_PARA_AFILIADO" } },
    });
    // Gestor de afiliados não enxerga o lead de EMPRESA: igual a inexistente.
    for (const leadId of [empresa.id, novoId() as Id]) {
      expect(await mundo.decisoes.decidir(leadId, "APROVAR", [parceiraA], null, gestor, REQUEST_ID)).toMatchObject({
        ok: false,
        erro: { codigo: "NAO_ENCONTRADO" },
      });
    }
    const semAvaliacao = await mundo.novoLead("AFILIADO");
    expect(await mundo.decisoes.decidir(semAvaliacao.id, "APROVAR", [parceiraA], null, gestor, REQUEST_ID)).toMatchObject({
      ok: false,
      erro: { codigo: "NAO_ENCONTRADO" },
    });
  });
});

describe("entrevista (Tarefa C)", () => {
  it("registra_entrevista_com_data_autor_e_anotacoes", async () => {
    const { mundo, gestor, lead } = await cenario();
    const anotacoes = "Anotações EXEMPLO FICTÍCIO da conversa";
    const r = await mundo.entrevistas.registrar(gestor, lead.id, { realizadaEm: REALIZADA_EM, anotacoes }, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.entrevistas).toHaveLength(1);
    expect(r.valor.entrevistas[0]).toMatchObject({ realizadaEm: REALIZADA_EM, entrevistadorId: gestor.id, anotacoes });
    const trilha = mundo.m.acesso.auditoria.registros.find((x) => x.acao === "entrevista_registrada");
    expect(trilha).toMatchObject({ alvoTipo: "avaliacao", alvoId: r.valor.id, requestId: REQUEST_ID });
    expect(JSON.stringify(mundo.m.acesso.auditoria.registros)).not.toContain(anotacoes);
  });

  it("entrevista_valida_texto_data_e_estado", async () => {
    const { mundo, gestor, lead } = await cenario();
    const registrar = (anotacoes: string, realizadaEm = REALIZADA_EM) =>
      mundo.entrevistas.registrar(gestor, lead.id, { realizadaEm, anotacoes }, REQUEST_ID);
    expect(await registrar("   ")).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(await registrar("x".repeat(4001))).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(await registrar("x".repeat(4000))).toMatchObject({ ok: true });
    // Data no futuro não é entrevista realizada.
    const futuro = new Date(mundo.deps.relogio.agora().getTime() + 24 * 60 * 60 * 1000);
    expect(await registrar("Anotação", futuro)).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });

    await mundo.decisoes.decidir(lead.id, "RECUSAR", [], "Motivo EXEMPLO FICTÍCIO", gestor, REQUEST_ID);
    expect(await registrar("Depois da decisão")).toMatchObject({
      ok: false,
      erro: { codigo: "CONFLITO", detalhes: { motivo: "AVALIACAO_ENCERRADA" } },
    });
  });
});

describe("dados pessoais da decisão (Review Focus 4)", () => {
  it("entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento", async () => {
    const amb = await criarAmbienteHttp();
    const ceo = await amb.entrar("CEO", "tok-ceo");
    const lead = await amb.atendimento.novoLeadDeTeste({ jornada: "AFILIADO" });
    const outro = await amb.atendimento.novoLeadDeTeste({ jornada: "AFILIADO" });
    for (const l of [lead, outro]) {
      const aberta = await amb.afiliados.avaliacao.abrir(ceo, l.id, REQUEST_ID);
      if (!aberta.ok) throw new Error(aberta.erro.mensagem);
    }
    const parceira = amb.afiliados.contas.adicionarParceira();
    const base = `/api/crm/v1/afiliados/avaliacoes`;
    const auth = { Authorization: "Bearer tok-ceo" };

    const ANOTACAO = "ANOTACAO-SECRETA-ENTREVISTA";
    const MOTIVO_APROVACAO = "MOTIVO-SECRETO-APROVACAO";
    const MOTIVO_REABERTURA = "MOTIVO-SECRETO-REABERTURA";
    const MOTIVO_RECUSA = "MOTIVO-SECRETO-RECUSA";
    const MOTIVO_LONGO = "MOTIVO-SECRETO-LONGO";
    const segredos = [ANOTACAO, MOTIVO_APROVACAO, MOTIVO_REABERTURA, MOTIVO_RECUSA, MOTIVO_LONGO];

    const entrevista = await request(amb.app)
      .post(`${base}/${lead.id}/entrevistas`)
      .set(auth)
      .send({ realizadaEm: REALIZADA_EM.toISOString(), anotacoes: `${ANOTACAO} conversa` });
    expect(entrevista.status).toBe(201);
    const aprovada = await request(amb.app)
      .post(`${base}/${lead.id}/decisao`)
      .set(auth)
      .send({ decisao: "APROVAR", frentes: [parceira], motivo: MOTIVO_APROVACAO });
    expect(aprovada.status).toBe(200);
    const reaberta = await request(amb.app).post(`${base}/${lead.id}/reabrir`).set(auth).send({ motivo: MOTIVO_REABERTURA });
    expect(reaberta.status).toBe(200);
    const recusada = await request(amb.app)
      .post(`${base}/${outro.id}/decisao`)
      .set(auth)
      .send({ decisao: "RECUSAR", motivo: MOTIVO_RECUSA });
    expect(recusada.status).toBe(200);
    // Erros: motivo longo demais (400) e decisão repetida (409) não ecoam o texto.
    const longo = await request(amb.app)
      .post(`${base}/${outro.id}/reabrir`)
      .set(auth)
      .send({ motivo: `${MOTIVO_LONGO} ${"x".repeat(1100)}` });
    expect(longo.status).toBe(400);
    const repetida = await request(amb.app)
      .post(`${base}/${outro.id}/decisao`)
      .set(auth)
      .send({ decisao: "RECUSAR", motivo: MOTIVO_LONGO });
    expect(repetida.status).toBe(409);
    expect(repetida.body.erro.detalhes.motivo).toBe("AVALIACAO_JA_DECIDIDA");

    const log = amb.linhasDeLog.join("\n");
    const eventos = JSON.stringify(amb.afiliados.outbox.eventos);
    const auditoria = JSON.stringify(amb.mundo.auditoria.registros);
    const erros = JSON.stringify([longo.body, repetida.body]);
    for (const segredo of segredos) {
      expect(log).not.toContain(segredo);
      expect(eventos).not.toContain(segredo);
      expect(auditoria).not.toContain(segredo);
      expect(erros).not.toContain(segredo);
    }
    // O evento existe e só tem ids; a ficha (quem avalia) lê os textos.
    expect(amb.afiliados.outbox.eventos.filter((e) => e.tipo === AFILIADO_APROVADO)).toHaveLength(1);
    expect(JSON.stringify(reaberta.body)).toContain(MOTIVO_REABERTURA);
    expect(JSON.stringify(entrevista.body)).toContain(ANOTACAO);
  });
});
