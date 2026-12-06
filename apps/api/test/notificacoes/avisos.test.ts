import { criarEvento, novoId, ok, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { USUARIO_DESATIVADO } from "../../src/modules/acesso/index.js";
import {
  LEAD_NA_RESERVA,
  PRAZO_ESTOURADO,
  type DadosPrazoEstourado,
} from "../../src/modules/atendimento/index.js";
import { LEAD_RECEBIDO } from "../../src/modules/captacao/index.js";
import { REQUEST_ID } from "../atendimento/mundo.js";
import { criarMundoNotificacoes } from "./mundo.js";

/** Quinta 03/12/2026 10h em São Paulo; o prazo (EXEMPLO FICTÍCIO, 30 min) vence às 10h30. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const QUI_10H31 = new Date("2026-12-03T13:31:00.000Z");

/** Fila de uma conta de parceiro com o atendente `a` e o gestor de parceiro dessa conta. */
async function cenario() {
  const w = await criarMundoNotificacoes();
  const conta = w.m.novaConta();
  const a = await w.atendentePronto();
  const gestor = await w.m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [conta] });
  const gestorDeOutra = await w.m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [w.m.novaConta()] });
  const { filaId } = await w.m.filaPronta(w.ceo, { membros: [a], contas: [conta] });
  return { ...w, conta, a, gestor, gestorDeOutra, filaId };
}

describe("notificacoes.avisos (T1.8)", () => {
  it("lead_atribuido_notifica_responsavel", async () => {
    const w = await cenario();
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    expect(lead.responsavelId).toBe(w.a.id);

    await w.entregar();

    const doA = w.avisosDe(w.a.id);
    expect(doA).toHaveLength(1);
    expect(doA[0]).toMatchObject({ tipo: "LEAD_ATRIBUIDO", canal: "CRM", leadId: lead.leadId, lidoEm: null });
    // Só o responsável: nem o CEO nem o gestor recebem o "atribuído".
    expect(w.avisosDe(w.ceo.id)).toHaveLength(0);
    expect(w.avisosDe(w.gestor.id)).toHaveLength(0);
    // Tempo real: só tipo e id do aviso.
    expect(w.tempoReal.publicadas).toEqual([{ usuarioId: w.a.id, tipo: "aviso", id: doA[0]!.id }]);
  });

  it("prazo_estourado_notifica_gestor", async () => {
    const w = await cenario();
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    await w.entregar();
    expect(await w.m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 0 }));

    await w.entregar();

    const tipos = (id: Id) => w.avisosDe(id).map((x) => x.tipo);
    expect(tipos(w.a.id)).toEqual(["LEAD_ATRIBUIDO", "PRAZO_ESTOURADO"]);
    expect(tipos(w.ceo.id)).toEqual(["PRAZO_ESTOURADO"]);
    expect(tipos(w.gestor.id)).toEqual(["PRAZO_ESTOURADO"]);
    expect(tipos(w.gestorDeOutra.id)).toEqual([]);
    expect(w.avisosDe(w.gestor.id)[0]!.leadId).toBe(lead.leadId);
  });

  it("lead_na_reserva_notifica_ceo_e_gestor_da_conta", async () => {
    const w = await cenario();
    await w.m.atendentes.alterarDisponibilidade(w.a, { disponivel: false, requestId: REQUEST_ID });
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    expect(lead.naReserva).toBe(true);

    await w.entregar();

    expect(w.avisosDe(w.ceo.id).map((x) => x.tipo).sort()).toEqual(["LEAD_ATRIBUIDO", "LEAD_NA_RESERVA"]);
    expect(w.avisosDe(w.gestor.id).map((x) => x.tipo)).toEqual(["LEAD_NA_RESERVA"]);
    expect(w.avisosDe(w.a.id)).toHaveLength(0);
    expect(w.avisosDe(w.gestorDeOutra.id)).toHaveLength(0);
    expect(w.m.outbox.eventos.some((e) => e.tipo === LEAD_NA_RESERVA)).toBe(true);
  });

  it("aviso_nunca_vai_a_quem_nao_enxerga_o_lead", async () => {
    const w = await cenario();
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const deOutraFila = await w.atendentePronto();
    await w.m.filaPronta(w.ceo, { membros: [deOutraFila] });
    const desativado = await w.m.acesso.semear({ perfil: "CEO", estado: "INATIVO" });
    // Evento forjado com destinatários que não enxergam o lead: ninguém deles recebe.
    const dados: DadosPrazoEstourado = {
      tarefaId: lead.tarefaId,
      leadId: lead.leadId,
      responsavelId: deOutraFila.id,
      filaId: w.filaId,
      naReserva: false,
      jornada: "EMPRESA",
      contaId: w.conta,
      vencimento: QUI_10H31.toISOString(),
      gestorIds: [w.gestorDeOutra.id, desativado.id, w.gestor.id],
    };
    await w.rodar(criarEvento(PRAZO_ESTOURADO, dados, w.m.relogio));

    expect(w.avisosDe(deOutraFila.id)).toHaveLength(0);
    expect(w.avisosDe(w.gestorDeOutra.id)).toHaveLength(0);
    expect(w.avisosDe(desativado.id)).toHaveLength(0);
    expect(w.avisosDe(w.gestor.id)).toHaveLength(1);
  });

  it("entrega_repetida_do_outbox_nao_duplica_aviso", async () => {
    const w = await cenario();
    await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const evento = w.m.outbox.eventos.find((e) => e.tipo === "LeadAtribuido")!;
    await w.rodar(evento);
    await w.rodar(evento);
    expect(w.avisosDe(w.a.id)).toHaveLength(1);
  });

  it("reenvio_em_lead_encerrado_avisa_responsavel", async () => {
    const w = await cenario();
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const evento = (novoLead: boolean) =>
      criarEvento(
        LEAD_RECEBIDO,
        { reciboId: novoId(), leadId: lead.leadId, chaveId: novoId(), jornada: "EMPRESA", contaId: w.conta, ofertaId: novoId(), novoLead },
        w.m.relogio,
      );
    // Lead aberto: o reenvio aparece na linha do tempo, sem aviso. Lead novo: avisado pelo LeadAtribuido.
    await w.rodar(evento(false));
    await w.rodar(evento(true));
    expect(w.avisosDe(w.a.id)).toHaveLength(0);

    // Encerra o lead (PERDIDO) e o contato manda de novo.
    const atual = (await w.m.funisRepo.buscarLead(lead.leadId))!;
    const funil = await w.m.funis.funilDe({ contaId: w.conta });
    if (!funil.ok) throw new Error(funil.erro.mensagem);
    const perdido = funil.valor.etapas.find((e) => e.categoriaBase === "PERDIDO")!;
    await w.m.gravar((tx) => w.m.funisRepo.salvarLead(tx, { ...atual, etapaId: perdido.id, motivoPerda: "x" }));
    await w.rodar(evento(false));

    expect(w.avisosDe(w.a.id).map((x) => x.tipo)).toEqual(["LEAD_REENVIADO"]);
    expect(w.avisosDe(w.ceo.id)).toHaveLength(0);
  });

  it("falha_de_notificacao_nao_afeta_lead", async () => {
    const w = await cenario();
    w.avisosRepo.falharAoGravar = new Error("banco de avisos fora");
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);

    // O manipulador lança (o outbox tentará de novo), mas o lead já está confirmado e intacto.
    await expect(w.entregar()).rejects.toThrow("banco de avisos fora");
    const gravado = await w.m.funisRepo.buscarLead(lead.leadId);
    expect(gravado?.responsavelId).toBe(w.a.id);
    expect((await w.m.distribuicaoRepo.tarefaAbertaDoLead(lead.leadId))?.id).toBe(lead.tarefaId);

    // Falha do tempo real: o aviso fica gravado, nada lança, o log só leva ids e código.
    w.avisosRepo.falharAoGravar = null;
    w.tempoReal.falhar = Object.assign(new Error("conexão caiu com dado@exemplo.test"), { code: "ECONNRESET" });
    const evento = w.m.outbox.eventos.find((e) => e.tipo === "LeadAtribuido")!;
    await expect(w.rodar(evento)).resolves.toBeUndefined();
    expect(w.avisosDe(w.a.id)).toHaveLength(1);
    expect(w.logs).toEqual([{ usuarioId: w.a.id, tipo: "aviso", codigo: "ECONNRESET" }]);
  });

  it("usuario_desativado_publica_desconectar", async () => {
    const w = await cenario();
    await w.rodar(criarEvento(USUARIO_DESATIVADO, { usuarioId: w.a.id }, w.m.relogio));
    expect(w.tempoReal.publicadas).toEqual([{ usuarioId: w.a.id, tipo: "desconectar", id: w.a.id }]);
  });

  it("evento_fora_do_formato_e_ignorado", async () => {
    const w = await cenario();
    await w.rodar(criarEvento("LeadAtribuido", { leadId: "nao-e-id", responsavelId: w.a.id }, w.m.relogio));
    await w.rodar(criarEvento(PRAZO_ESTOURADO, { leadId: novoId(), responsavelId: 5, gestorIds: [] }, w.m.relogio));
    expect(w.avisosRepo.avisos).toHaveLength(0);
  });
});

describe("atendimento.prazos (correções herdadas da Tarefa E)", () => {
  it("prazos_isolam_falha_por_tarefa", async () => {
    const w = await cenario();
    const primeiro = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const segundo = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    // O dublê ignora os argumentos; o verificador passa (tx, tarefaId), como no Prisma.
    const repo = w.m.distribuicaoRepo as unknown as { travarTarefa: (tx: unknown, tarefaId: Id) => Promise<void> };
    const original = repo.travarTarefa.bind(repo);
    repo.travarTarefa = async (tx, tarefaId) => {
      if (tarefaId === primeiro.tarefaId) throw Object.assign(new Error("deadlock com dado@exemplo.test"), { code: "40P01" });
      return original(tx, tarefaId);
    };
    const falhas: unknown[] = [];

    const r = await w.m.prazos.verificar(QUI_10H31, { aoFalhar: (f) => falhas.push(f) });

    expect(r).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 1 }));
    expect(falhas).toEqual([{ tarefaId: primeiro.tarefaId, codigo: "40P01" }]);
    expect((await w.m.distribuicaoRepo.buscarTarefa(segundo.tarefaId))!.prazoEstouradoEm).toEqual(QUI_10H31);
    // A que falhou fica sem marca e volta na próxima passada.
    repo.travarTarefa = original;
    expect(await w.m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 0 }));
  });

  it("prazos_tarefas_que_falham_nao_bloqueiam_as_demais_alem_do_limite_da_passada", async () => {
    const w = await cenario();
    for (let i = 0; i < 3; i++) await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const ordem = (await w.m.distribuicaoRepo.vencidasSemAlerta(QUI_10H31, 10)).map((c) => c.tarefaId);
    expect(ordem).toHaveLength(3);
    const [ruim1, ruim2, boa] = ordem as [Id, Id, Id];
    const repo = w.m.distribuicaoRepo as unknown as { travarTarefa: (tx: unknown, tarefaId: Id) => Promise<void> };
    const original = repo.travarTarefa.bind(repo);
    repo.travarTarefa = async (tx, tarefaId) => {
      if (tarefaId === ruim1 || tarefaId === ruim2) throw Object.assign(new Error("falha fixa"), { code: "40P01" });
      return original(tx, tarefaId);
    };

    // Com limite 2, a primeira passada só vê as duas que falham.
    expect(await w.m.prazos.verificar(QUI_10H31, { limite: 2 })).toEqual(ok({ alertados: 0, redistribuidos: 0, falharam: 2 }));
    // A segunda segue adiante (cursor) e chega à terceira, em vez de reler sempre as mesmas duas.
    expect(await w.m.prazos.verificar(QUI_10H31, { limite: 2 })).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 0 }));
    expect((await w.m.distribuicaoRepo.buscarTarefa(boa))!.prazoEstouradoEm).toEqual(QUI_10H31);
    // Chegou ao fim da lista: recomeça do início e tenta as que falharam de novo.
    expect(await w.m.prazos.verificar(QUI_10H31, { limite: 2 })).toEqual(ok({ alertados: 0, redistribuidos: 0, falharam: 2 }));
    // Curada a falha, a próxima passada as alerta.
    repo.travarTarefa = original;
    expect(await w.m.prazos.verificar(QUI_10H31, { limite: 2 })).toEqual(ok({ alertados: 2, redistribuidos: 0, falharam: 0 }));
  });

  it("redistribuir_tarefa_ja_alertada_avisa_o_novo_responsavel", async () => {
    const w = await cenario();
    const b = await w.atendentePronto();
    const r = await w.m.gerenciarFilas.adicionarMembro(w.ceo, { filaId: w.filaId, usuarioId: b.id, requestId: REQUEST_ID });
    if (!r.ok) throw new Error(r.erro.mensagem);
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    // O rodízio escolhe um dos dois; o outro recebe a redistribuição.
    const novo = lead.responsavelId === w.a.id ? b : w.a;
    await w.m.prazos.verificar(QUI_10H31);
    await w.entregar();
    expect(w.avisosDe(novo.id)).toHaveLength(0);

    const red = await w.m.distribuicao.redistribuir(lead.leadId, novo.id, w.ceo, { requestId: REQUEST_ID });
    expect(red.ok).toBe(true);
    await w.entregar();

    expect(w.avisosDe(novo.id).map((x) => x.tipo).sort()).toEqual(["LEAD_ATRIBUIDO", "PRAZO_ESTOURADO"]);
    // Os gestores já foram avisados na primeira vez: não recebem de novo.
    expect(w.avisosDe(w.gestor.id).filter((x) => x.tipo === "PRAZO_ESTOURADO")).toHaveLength(1);
    // O verificador não alerta de novo (a marca da tarefa ficou).
    expect(await w.m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 0, redistribuidos: 0, falharam: 0 }));
  });

  it("redistribuir_tarefa_sem_alerta_nao_emite_prazo", async () => {
    const w = await cenario();
    const b = await w.atendentePronto();
    await w.m.gerenciarFilas.adicionarMembro(w.ceo, { filaId: w.filaId, usuarioId: b.id, requestId: REQUEST_ID });
    const lead = await w.chegaLead(w.filaId, w.conta, QUI_10H);
    const novo = lead.responsavelId === w.a.id ? b : w.a;
    const red = await w.m.distribuicao.redistribuir(lead.leadId, novo.id, w.ceo, { requestId: REQUEST_ID });
    expect(red.ok).toBe(true);
    expect(w.m.outbox.eventos.filter((e) => e.tipo === PRAZO_ESTOURADO)).toHaveLength(0);
  });
});
