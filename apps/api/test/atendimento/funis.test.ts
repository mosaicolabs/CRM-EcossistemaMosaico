import { novoId, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it, vi } from "vitest";
import {
  ETAPA_ALTERADA,
  EXEMPLO_FICTICIO_ETAPAS_PADRAO,
  FUNIL_PADRAO_ID,
  agruparPorCategoriaBase,
  criarEtapa,
  type CategoriaBase,
  type Etapa,
  type Funil,
} from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento, INICIO, REQUEST_ID } from "./mundo.js";

const ACAO_LEAD = "atendimento.lead_etapa_alterada";

async function mundoComCeo() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const r = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!r.ok) throw new Error(r.erro.mensagem);
  return { m, ceo };
}

const etapaDe = (funil: Funil, categoria: CategoriaBase): Etapa => {
  const e = funil.etapas.find((x) => x.categoriaBase === categoria);
  if (!e) throw new Error(`sem etapa ${categoria}`);
  return e;
};

async function padrao(m: ReturnType<typeof criarMundoAtendimento>): Promise<Funil> {
  const f = await m.funisRepo.buscarFunilPadrao();
  if (!f) throw new Error("sem funil padrão");
  return f;
}

describe("atendimento.funis", () => {
  it("etapa_sem_categoria_invalida", async () => {
    const relogio = new RelogioFixo(INICIO);
    const funilId = novoId();
    for (const categoriaBase of [undefined, "OUTRA" as CategoriaBase, "" as CategoriaBase]) {
      const r = criarEtapa({ funilId, nome: "Sem categoria", categoriaBase, ordem: 0 }, relogio);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "categoriaBase" } });
    }

    const { m, ceo } = await mundoComCeo();
    const antes = (await padrao(m)).etapas.length;
    const semCategoria = await m.gerenciarFunis.criarEtapa(ceo, {
      funilId: FUNIL_PADRAO_ID,
      nome: "Sem categoria",
      categoriaBase: undefined,
      requestId: REQUEST_ID,
    });
    expect(semCategoria.ok).toBe(false);
    if (!semCategoria.ok) expect(semCategoria.erro.detalhes).toEqual({ campo: "categoriaBase" });
    const invalida = await m.gerenciarFunis.alterarEtapa(ceo, {
      funilId: FUNIL_PADRAO_ID,
      etapaId: EXEMPLO_FICTICIO_ETAPAS_PADRAO[1]!.id,
      categoriaBase: "QUALQUER" as CategoriaBase,
      requestId: REQUEST_ID,
    });
    expect(invalida.ok).toBe(false);
    expect((await padrao(m)).etapas.length).toBe(antes);

    const comCategoria = await m.gerenciarFunis.criarEtapa(ceo, {
      funilId: FUNIL_PADRAO_ID,
      nome: "Proposta enviada",
      categoriaBase: "EM_ANDAMENTO",
      requestId: REQUEST_ID,
    });
    expect(comCategoria.ok).toBe(true);
    if (comCategoria.ok) expect(comCategoria.valor).toMatchObject({ categoriaBase: "EM_ANDAMENTO", ordem: antes, exemploFicticio: false });
  });

  it("perder_sem_motivo_falha", async () => {
    const { m, ceo } = await mundoComCeo();
    const lead = await m.novoLeadDeTeste();
    const perdido = etapaDe(await padrao(m), "PERDIDO");
    const eventosAntes = m.outbox.eventos.length;

    for (const motivo of [undefined, "", "   "]) {
      const r = await m.etapas.mover(lead.id, perdido.id, ceo, motivo, { requestId: REQUEST_ID });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "motivo" } });
    }
    const longo = await m.etapas.mover(lead.id, perdido.id, ceo, "x".repeat(501), { requestId: REQUEST_ID });
    expect(longo.ok).toBe(false);
    // Nada mudou: lead na entrada, sem evento nem auditoria.
    expect((await m.funisRepo.buscarLead(lead.id))?.etapaId).toBe(lead.etapaId);
    expect(m.outbox.eventos.length).toBe(eventosAntes);
    expect(m.acesso.auditoria.registros.filter((r) => r.acao === ACAO_LEAD)).toHaveLength(0);

    const motivo = "Sem orçamento neste semestre";
    const ok = await m.etapas.mover(lead.id, perdido.id, ceo, `  ${motivo}  `, { requestId: REQUEST_ID });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.valor.estado).toBe("PERDIDO");
    expect(await m.funisRepo.buscarLead(lead.id)).toMatchObject({ etapaId: perdido.id, motivoPerda: motivo });

    const evento = m.outbox.eventos.at(-1)!;
    expect(evento.tipo).toBe(ETAPA_ALTERADA);
    expect(evento.dados).toEqual({
      leadId: lead.id,
      jornada: "EMPRESA",
      contaId: lead.contaId,
      funilId: FUNIL_PADRAO_ID,
      etapaAnteriorId: lead.etapaId,
      categoriaAnterior: "NOVO",
      etapaId: perdido.id,
      categoria: "PERDIDO",
    });
    // O motivo (texto livre) nunca vai para evento nem auditoria.
    const auditoria = m.acesso.auditoria.registros.filter((r) => r.acao === ACAO_LEAD);
    expect(auditoria).toHaveLength(1);
    expect(JSON.stringify([evento, auditoria])).not.toContain("orçamento");

    // Sair do PERDIDO limpa o motivo; outras etapas não exigem motivo. Reabrir exige a próxima
    // ação (T1.6: todo lead aberto tem uma tarefa aberta).
    const andamento = etapaDe(await padrao(m), "EM_ANDAMENTO");
    const semProxima = await m.etapas.mover(lead.id, andamento.id, ceo, undefined, { requestId: REQUEST_ID });
    expect(!semProxima.ok && semProxima.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "proxima" } });
    const reaberto = await m.etapas.mover(lead.id, andamento.id, ceo, undefined, {
      requestId: REQUEST_ID,
      proxima: { descricao: "Retomar o contato", vencimento: new Date(m.relogio.agora().getTime() + 3_600_000) },
    });
    expect(reaberto.ok && reaberto.valor.estado).toBe("ABERTO");
    expect((await m.funisRepo.buscarLead(lead.id))?.motivoPerda).toBeNull();
  });

  it("funil_proprio_tem_precedencia_sobre_padrao", async () => {
    const { m, ceo } = await mundoComCeo();
    const conta = m.novaConta();
    const outraConta = m.novaConta();
    const campanha = m.novaCampanha(conta);
    const outraCampanha = m.novaCampanha(conta);

    const deOnde = async (alvo: { contaId: Id; campanhaId?: Id }) => {
      const r = await m.funis.funilDe(alvo);
      if (!r.ok) throw new Error(r.erro.mensagem);
      return r.valor;
    };
    expect((await deOnde({ contaId: conta, campanhaId: campanha })).id).toBe(FUNIL_PADRAO_ID);

    const daConta = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: conta, requestId: REQUEST_ID });
    if (!daConta.ok) throw new Error(daConta.erro.mensagem);
    // Copiado do padrão: mesmas etapas (nome, categoria, ordem), ids novos.
    const p = await padrao(m);
    expect(daConta.valor.etapas.map((e) => [e.nome, e.categoriaBase, e.ordem])).toEqual(
      p.etapas.map((e) => [e.nome, e.categoriaBase, e.ordem]),
    );
    expect(daConta.valor.etapas.some((e) => p.etapas.some((x) => x.id === e.id))).toBe(false);

    expect((await deOnde({ contaId: conta })).id).toBe(daConta.valor.id);
    expect((await deOnde({ contaId: conta, campanhaId: campanha })).id).toBe(daConta.valor.id);
    expect((await deOnde({ contaId: outraConta })).id).toBe(FUNIL_PADRAO_ID);

    const daCampanha = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CAMPANHA", campanhaId: campanha, requestId: REQUEST_ID });
    if (!daCampanha.ok) throw new Error(daCampanha.erro.mensagem);
    expect(daCampanha.valor).toMatchObject({ escopo: "CAMPANHA", contaId: conta, campanhaId: campanha });
    expect((await deOnde({ contaId: conta, campanhaId: campanha })).id).toBe(daCampanha.valor.id);
    expect((await deOnde({ contaId: conta, campanhaId: outraCampanha })).id).toBe(daConta.valor.id);
    // Campanha de outra conta não vale para esta conta.
    expect((await deOnde({ contaId: outraConta, campanhaId: campanha })).id).toBe(FUNIL_PADRAO_ID);

    // O lead nasce na etapa NOVO do funil escolhido.
    const lead = await m.novoLeadDeTeste({ contaId: conta, campanhaId: campanha });
    expect(lead.funilId).toBe(daCampanha.valor.id);
    expect(lead.etapaId).toBe(etapaDe(daCampanha.valor, "NOVO").id);

    // Um funil por conta e por campanha; conta e campanha precisam existir.
    const repetido = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: conta, requestId: REQUEST_ID });
    expect(!repetido.ok && repetido.erro.codigo).toBe("CONFLITO");
    const semConta = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: novoId(), requestId: REQUEST_ID });
    expect(!semConta.ok && semConta.erro.codigo).toBe("NAO_ENCONTRADO");
    const semCampanha = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CAMPANHA", campanhaId: novoId(), requestId: REQUEST_ID });
    expect(!semCampanha.ok && semCampanha.erro.codigo).toBe("NAO_ENCONTRADO");
  });

  it("excluir_etapa_com_leads_exige_destino", async () => {
    const { m, ceo } = await mundoComCeo();
    const conta = m.novaConta();
    const proprio = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: conta, requestId: REQUEST_ID });
    if (!proprio.ok) throw new Error(proprio.erro.mensagem);
    const [l1, l2] = [await m.novoLeadDeTeste({ contaId: conta }), await m.novoLeadDeTeste({ contaId: conta })];
    const novo = etapaDe(proprio.valor, "NOVO");
    const andamento = etapaDe(proprio.valor, "EM_ANDAMENTO");
    const perdido = etapaDe(proprio.valor, "PERDIDO");
    const doPadrao = etapaDe(await padrao(m), "EM_ANDAMENTO");
    // Uma NOVO a mais, para a regra "ao menos uma NOVO" não impedir a exclusão.
    const segundaNovo = await m.gerenciarFunis.criarEtapa(ceo, { funilId: proprio.valor.id, nome: "Novo (site)", categoriaBase: "NOVO", requestId: REQUEST_ID });
    if (!segundaNovo.ok) throw new Error(segundaNovo.erro.mensagem);
    const base = { funilId: proprio.valor.id, etapaId: novo.id, requestId: REQUEST_ID };

    const semDestino = await m.gerenciarFunis.excluirEtapa(ceo, base);
    expect(!semDestino.ok && semDestino.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { campo: "destinoEtapaId" } });
    const outroFunil = await m.gerenciarFunis.excluirEtapa(ceo, { ...base, destinoEtapaId: doPadrao.id });
    expect(!outroFunil.ok && outroFunil.erro).toMatchObject({ codigo: "NAO_ENCONTRADO", detalhes: { campo: "destinoEtapaId" } });
    const paraSiMesma = await m.gerenciarFunis.excluirEtapa(ceo, { ...base, destinoEtapaId: novo.id });
    expect(paraSiMesma.ok).toBe(false);
    // Destino PERDIDO exige motivo (a regra de perder vale também aqui); nada é gravado pela metade.
    const perderSemMotivo = await m.gerenciarFunis.excluirEtapa(ceo, { ...base, destinoEtapaId: perdido.id });
    expect(!perderSemMotivo.ok && perderSemMotivo.erro.detalhes).toEqual({ campo: "motivo" });
    expect(await m.funisRepo.buscarEtapa(novo.id)).not.toBeNull();
    expect((await m.funisRepo.buscarLead(l1.id))?.etapaId).toBe(novo.id);
    const eventosAntes = m.outbox.eventos.length;

    const r = await m.gerenciarFunis.excluirEtapa(ceo, { ...base, destinoEtapaId: andamento.id });
    expect(r.ok && r.valor).toEqual({ leadsMovidos: 2 });
    expect(await m.funisRepo.buscarEtapa(novo.id)).toBeNull();
    for (const l of [l1, l2]) expect((await m.funisRepo.buscarLead(l.id))?.etapaId).toBe(andamento.id);
    // Cada lead movido: auditoria e EtapaAlterada, na mesma transação da exclusão.
    const novos = m.outbox.eventos.slice(eventosAntes);
    expect(novos.map((e) => e.tipo)).toEqual([ETAPA_ALTERADA, ETAPA_ALTERADA]);
    expect(m.acesso.auditoria.registros.filter((a) => a.acao === ACAO_LEAD).map((a) => a.alvoId).sort()).toEqual([l1.id, l2.id].sort());
    expect(m.acesso.auditoria.registros.at(-1)).toMatchObject({
      acao: "atendimento.etapa_excluida",
      metadados: { destinoEtapaId: andamento.id, leadsMovidos: "2" },
    });

    // Etapa sem leads sai sem destino; a última NOVO não sai.
    const vazia = await m.gerenciarFunis.excluirEtapa(ceo, { funilId: proprio.valor.id, etapaId: perdido.id, requestId: REQUEST_ID });
    expect(vazia.ok && vazia.valor).toEqual({ leadsMovidos: 0 });
    const ultimaNovo = await m.gerenciarFunis.excluirEtapa(ceo, { funilId: proprio.valor.id, etapaId: segundaNovo.valor.id, requestId: REQUEST_ID });
    expect(!ultimaNovo.ok && ultimaNovo.erro.codigo).toBe("CONFLITO");
  });

  it("metricas_agrupam_por_categoria_base", async () => {
    // Função pura: soma por categoria dentro de cada jornada, nunca entre jornadas.
    const metricas = agruparPorCategoriaBase([
      { jornada: "EMPRESA", categoriaBase: "NOVO", total: 2 },
      { jornada: "EMPRESA", categoriaBase: "NOVO", total: 1 },
      { jornada: "EMPRESA", categoriaBase: "GANHO", total: 1 },
      { jornada: "AFILIADO", categoriaBase: "NOVO", total: 5 },
    ]);
    expect(metricas).toEqual([
      { jornada: "AFILIADO", porCategoria: { NOVO: 5, EM_ANDAMENTO: 0, GANHO: 0, PERDIDO: 0 }, total: 5 },
      { jornada: "EMPRESA", porCategoria: { NOVO: 3, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 }, total: 4 },
      { jornada: "COMPRADOR_PARCEIRO", porCategoria: { NOVO: 0, EM_ANDAMENTO: 0, GANHO: 0, PERDIDO: 0 }, total: 0 },
    ]);

    // Ponta a ponta: funis diferentes, etapas com nomes diferentes, mesma categoria base.
    const { m, ceo } = await mundoComCeo();
    const conta = m.novaConta();
    const proprio = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: conta, requestId: REQUEST_ID });
    if (!proprio.ok) throw new Error(proprio.erro.mensagem);
    const renomeada = await m.gerenciarFunis.alterarEtapa(ceo, {
      funilId: proprio.valor.id,
      etapaId: etapaDe(proprio.valor, "GANHO").id,
      nome: "Contrato assinado",
      requestId: REQUEST_ID,
    });
    if (!renomeada.ok) throw new Error(renomeada.erro.mensagem);

    const emp1 = await m.novoLeadDeTeste({ jornada: "EMPRESA", contaId: conta });
    await m.novoLeadDeTeste({ jornada: "EMPRESA" });
    const comp = await m.novoLeadDeTeste({ jornada: "COMPRADOR_PARCEIRO" });
    await m.novoLeadDeTeste({ jornada: "AFILIADO" });
    expect((await m.etapas.mover(emp1.id, renomeada.valor.id, ceo, undefined, { requestId: REQUEST_ID })).ok).toBe(true);
    const ganhoPadrao = etapaDe(await padrao(m), "GANHO");
    expect((await m.etapas.mover(comp.id, ganhoPadrao.id, ceo, undefined, { requestId: REQUEST_ID })).ok).toBe(true);

    const todas = await m.funis.metricasPorCategoria();
    expect(todas).toEqual([
      { jornada: "AFILIADO", porCategoria: { NOVO: 1, EM_ANDAMENTO: 0, GANHO: 0, PERDIDO: 0 }, total: 1 },
      { jornada: "EMPRESA", porCategoria: { NOVO: 1, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 }, total: 2 },
      { jornada: "COMPRADOR_PARCEIRO", porCategoria: { NOVO: 0, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 }, total: 1 },
    ]);
    const daConta = await m.funis.metricasPorCategoria({ contaId: conta });
    expect(daConta.find((x) => x.jornada === "EMPRESA")).toEqual({
      jornada: "EMPRESA",
      porCategoria: { NOVO: 0, EM_ANDAMENTO: 0, GANHO: 1, PERDIDO: 0 },
      total: 1,
    });
  });

  it("mover_so_no_funil_do_lead_e_so_ceo_ou_responsavel", async () => {
    const { m, ceo } = await mundoComCeo();
    const atendente = await m.acesso.semear({ perfil: "ATENDENTE" });
    const outro = await m.acesso.semear({ perfil: "ATENDENTE" });
    const conta = m.novaConta();
    // Gestor de parceiro com outra conta na carteira (o sem conta recebe SEM_PERMISSAO: T1.6).
    const gestor = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [m.novaConta()] });
    const proprio = await m.gerenciarFunis.criarProprio(ceo, { escopo: "CONTA", contaId: conta, requestId: REQUEST_ID });
    if (!proprio.ok) throw new Error(proprio.erro.mensagem);
    const lead = await m.novoLeadDeTeste({ contaId: conta, responsavelId: atendente.id });
    const daqui = etapaDe(proprio.valor, "EM_ANDAMENTO");
    const doPadrao = etapaDe(await padrao(m), "EM_ANDAMENTO");

    const foraDoFunil = await m.etapas.mover(lead.id, doPadrao.id, ceo, undefined, { requestId: REQUEST_ID });
    expect(!foraDoFunil.ok && foraDoFunil.erro).toMatchObject({ codigo: "NAO_ENCONTRADO", detalhes: { campo: "etapaId" } });
    const mesma = await m.etapas.mover(lead.id, lead.etapaId, ceo, undefined, { requestId: REQUEST_ID });
    expect(!mesma.ok && mesma.erro.codigo).toBe("CONFLITO");
    const inexistente = await m.etapas.mover(novoId(), daqui.id, ceo, undefined, { requestId: REQUEST_ID });
    expect(!inexistente.ok && inexistente.erro.codigo).toBe("NAO_ENCONTRADO");

    // Quem não enxerga o lead (lead sem fila, de outro responsável; conta fora da carteira) não
    // descobre que ele existe.
    for (const quem of [outro, gestor]) {
      const r = await m.etapas.mover(lead.id, daqui.id, quem, undefined, { requestId: REQUEST_ID });
      expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    }
    expect((await m.etapas.mover(lead.id, daqui.id, atendente, undefined, { requestId: REQUEST_ID })).ok).toBe(true);
    // Responsável desativado deixa de mover (sem escopo nenhum: SEM_PERMISSAO).
    await m.acesso.desativarUsuario.executar(ceo, { usuarioId: atendente.id, requestId: REQUEST_ID });
    const desativado = await m.acesso.usuarios.buscarPorId(atendente.id);
    const r = await m.etapas.mover(lead.id, lead.etapaId, desativado!, undefined, { requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("so_ceo_configura_funis_e_categoria_de_etapa_com_leads_nao_muda", async () => {
    const { m, ceo } = await mundoComCeo();
    for (const perfil of ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"] as const) {
      const u = await m.acesso.semear({ perfil });
      const tentativas = [
        await m.gerenciarFunis.listar(u, { limite: 10, deslocamento: 0 }),
        await m.gerenciarFunis.criarProprio(u, { escopo: "CONTA", contaId: m.novaConta(), requestId: REQUEST_ID }),
        await m.gerenciarFunis.renomear(u, { funilId: FUNIL_PADRAO_ID, nome: "X", requestId: REQUEST_ID }),
        await m.gerenciarFunis.criarEtapa(u, { funilId: FUNIL_PADRAO_ID, nome: "X", categoriaBase: "NOVO", requestId: REQUEST_ID }),
        await m.gerenciarFunis.excluirEtapa(u, { funilId: FUNIL_PADRAO_ID, etapaId: EXEMPLO_FICTICIO_ETAPAS_PADRAO[2]!.id, requestId: REQUEST_ID }),
      ];
      for (const t of tentativas) expect(!t.ok && t.erro.codigo).toBe("SEM_PERMISSAO");
    }
    const padraoExcluir = await m.gerenciarFunis.excluir(ceo, { funilId: FUNIL_PADRAO_ID, requestId: REQUEST_ID });
    expect(!padraoExcluir.ok && padraoExcluir.erro.codigo).toBe("CONFLITO");

    await m.novoLeadDeTeste();
    const entrada = EXEMPLO_FICTICIO_ETAPAS_PADRAO[0]!.id;
    const trocar = await m.gerenciarFunis.alterarEtapa(ceo, { funilId: FUNIL_PADRAO_ID, etapaId: entrada, categoriaBase: "GANHO", requestId: REQUEST_ID });
    expect(!trocar.ok && trocar.erro).toMatchObject({ codigo: "CONFLITO", detalhes: { campo: "categoriaBase" } });
    // Aprovar a etapa (tirar EXEMPLO FICTÍCIO) e renomear continuam permitidos.
    const aprovada = await m.gerenciarFunis.alterarEtapa(ceo, { funilId: FUNIL_PADRAO_ID, etapaId: entrada, nome: "Entrada", exemploFicticio: false, requestId: REQUEST_ID });
    expect(aprovada.ok && aprovada.valor).toMatchObject({ nome: "Entrada", categoriaBase: "NOVO", exemploFicticio: false });
    // Nome repetido no funil conflita.
    const repetido = await m.gerenciarFunis.criarEtapa(ceo, { funilId: FUNIL_PADRAO_ID, nome: "entrada", categoriaBase: "NOVO", requestId: REQUEST_ID });
    expect(!repetido.ok && repetido.erro.codigo).toBe("CONFLITO");
  });

  it("seed_cria_funil_padrao_exemplo_ficticio_e_nao_recria_etapa_removida", async () => {
    const m = criarMundoAtendimento();
    // Sem CEO: o funil padrão sai mesmo assim; a marca não (a reserva espera o CEO).
    const primeiro = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
    expect(primeiro.ok && primeiro.valor).toMatchObject({ aguardandoCeo: true, funilPadraoCriado: true, criados: 0 });
    const p = await padrao(m);
    expect(p.id).toBe(FUNIL_PADRAO_ID);
    expect(p.etapas.map((e) => e.id)).toEqual(EXEMPLO_FICTICIO_ETAPAS_PADRAO.map((e) => e.id));
    expect(p.etapas.every((e) => e.exemploFicticio)).toBe(true);

    const ceo = await m.acesso.semear({ perfil: "CEO" });
    const removida = EXEMPLO_FICTICIO_ETAPAS_PADRAO[2]!.id;
    expect((await m.gerenciarFunis.excluirEtapa(ceo, { funilId: FUNIL_PADRAO_ID, etapaId: removida, requestId: REQUEST_ID })).ok).toBe(true);

    const segundo = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
    expect(segundo.ok && segundo.valor).toMatchObject({ aguardandoCeo: false, funilPadraoCriado: false, criados: 1 });
    expect((await padrao(m)).etapas.map((e) => e.id)).not.toContain(removida);
    const terceiro = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: false });
    expect(terceiro.ok && terceiro.valor.jaAplicado).toBe(true);
  });

  it("mover_para_a_etapa_atual_conflita_antes_de_travar_a_etapa", async () => {
    const { m, ceo } = await mundoComCeo();
    const lead = await m.novoLeadDeTeste();
    const travarEtapa = vi.spyOn(m.funisRepo, "travarEtapa");
    const r = await m.etapas.mover(lead.id, lead.etapaId, ceo, undefined, { requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
    // Travar a etapa atual depois do lead invertia a ordem da exclusão de etapa (deadlock 40P01).
    expect(travarEtapa).not.toHaveBeenCalled();
    expect(m.outbox.eventos.filter((e) => e.tipo === ETAPA_ALTERADA)).toHaveLength(0);
  });
});
