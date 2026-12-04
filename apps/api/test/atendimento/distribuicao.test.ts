import { novoId, ok, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import type { Perfil, Usuario } from "../../src/modules/acesso/index.js";
import {
  Distribuicao,
  FILA_RESERVA_ID,
  Prazos,
  LEAD_ATRIBUIDO,
  LEAD_NA_RESERVA,
  PRAZO_ESTOURADO,
  novoLead,
  type DadosLeadAtribuido,
  type DadosLeadNaReserva,
  type DadosPrazoEstourado,
  type Jornada,
} from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento, REQUEST_ID, SEG_A_SEX_8_18 } from "./mundo.js";

type Mundo = ReturnType<typeof criarMundoAtendimento>;

/** Quinta 03/12/2026 10h em São Paulo. */
const QUI_10H = new Date("2026-12-03T13:00:00.000Z");
const QUI_10H29 = new Date("2026-12-03T13:29:00.000Z");
const QUI_10H30 = new Date("2026-12-03T13:30:00.000Z");
const QUI_10H31 = new Date("2026-12-03T13:31:00.000Z");
/** Sábado 05/12/2026 22h em São Paulo. */
const SAB_22H = new Date("2026-12-06T01:00:00.000Z");
/** Segunda 07/12/2026 8h30 em São Paulo (8h do expediente de exemplo + 30 min de prazo). */
const SEG_8H30 = new Date("2026-12-07T11:30:00.000Z");

/** CEO, funil padrão e a reserva (EXEMPLO FICTÍCIO: 8h–18h seg–sex, 30 min) com o CEO na carteira. */
async function preparar() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const semeado = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  return { m, ceo };
}

/** Usuário ATIVO com horário (EXEMPLO FICTÍCIO 8h–18h seg–sex) e interruptor ligado. */
async function atendentePronto(m: Mundo, ceo: Usuario, perfil: Perfil = "ATENDENTE", contas: Id[] = []) {
  const u = await m.acesso.semear({ perfil, contas });
  const h = await m.atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
  if (!h.ok) throw new Error(h.erro.mensagem);
  const d = await m.atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
  if (!d.ok) throw new Error(d.erro.mensagem);
  return u;
}

/** Um lead chega pela chave da fila e é distribuído (como a captação fará, numa transação só). */
async function chegaLead(m: Mundo, filaId: Id, contaId: Id, instante: Date, jornada: Jornada = "EMPRESA") {
  const funil = await m.funis.funilDe({ contaId });
  if (!funil.ok) throw new Error(funil.erro.mensagem);
  const lead = novoLead({ jornada, contaId, ofertaId: novoId(), filaId }, funil.valor, m.relogio);
  if (!lead.ok) throw new Error(lead.erro.mensagem);
  const r = await m.uow.executar((tx) => m.distribuicao.atribuir(tx, lead.valor, instante, { requestId: REQUEST_ID }));
  if (!r.ok) throw new Error(r.erro.mensagem);
  return { leadId: lead.valor.id, ...r.valor };
}

const eventos = <D>(m: Mundo, tipo: string) => m.outbox.eventos.filter((e) => e.tipo === tipo).map((e) => e.dados as D);

describe("atendimento.distribuicao (T1.5)", () => {
  it("rodizio_alterna_entre_disponiveis_da_carteira", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a, b] });

    const responsaveis: (Id | null)[] = [];
    for (let i = 0; i < 4; i += 1) responsaveis.push((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId);

    expect(responsaveis).toEqual([a.id, b.id, a.id, b.id]);
    const atribuidos = eventos<DadosLeadAtribuido>(m, LEAD_ATRIBUIDO);
    expect(atribuidos.map((e) => e.responsavelId)).toEqual([a.id, b.id, a.id, b.id]);
    expect(atribuidos.every((e) => e.filaUsada === filaId && e.motivo === "ATRIBUICAO_INICIAL")).toBe(true);
    // Só ids e enums no evento.
    expect(Object.keys(atribuidos[0]!).sort()).toEqual(
      ["atorId", "contaId", "filaUsada", "jornada", "leadId", "motivo", "responsavelAnteriorId", "responsavelId"].sort(),
    );
    expect(eventos(m, LEAD_NA_RESERVA)).toHaveLength(0);
  });

  it("rodizio_pula_quem_ficou_indisponivel_e_segue_a_ordem_da_carteira", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const c = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a, b, c] });
    expect((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId).toBe(a.id);
    await m.atendentes.alterarDisponibilidade(b, { disponivel: false, requestId: REQUEST_ID });
    expect((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId).toBe(c.id);
    await m.atendentes.alterarDisponibilidade(b, { disponivel: true, requestId: REQUEST_ID });
    expect((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId).toBe(a.id);
    expect((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId).toBe(b.id);
  });

  it("atendente_fora_da_carteira_nunca_recebe", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const fora = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a] });
    // `fora` está disponível e é da carteira de OUTRA fila.
    await m.filaPronta(ceo, { membros: [fora] });

    const recebidos = new Set<Id | null>();
    for (let i = 0; i < 5; i += 1) recebidos.add((await chegaLead(m, filaId, contas[0]!, QUI_10H)).responsavelId);
    expect([...recebidos]).toEqual([a.id]);

    // Com o único membro indisponível, vai para a reserva, nunca para quem está fora da carteira.
    await m.atendentes.alterarDisponibilidade(a, { disponivel: false, requestId: REQUEST_ID });
    const r = await chegaLead(m, filaId, contas[0]!, QUI_10H);
    expect(r.responsavelId).toBe(ceo.id);
    expect(r.responsavelId).not.toBe(fora.id);
  });

  it("ninguem_disponivel_vai_para_reserva_e_alerta_gestor", async () => {
    const { m, ceo } = await preparar();
    const contaParceiro = m.novaConta();
    const a = await atendentePronto(m, ceo);
    const gestorDaConta = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaParceiro] });
    const gestorDeOutra = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [m.novaConta()] });
    const gestorAfiliados = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const { filaId } = await m.filaPronta(ceo, { membros: [a], contas: [contaParceiro], jornada: "COMPRADOR_PARCEIRO" });
    await m.atendentes.alterarDisponibilidade(a, { disponivel: false, requestId: REQUEST_ID });

    const r = await chegaLead(m, filaId, contaParceiro, QUI_10H, "COMPRADOR_PARCEIRO");

    // Aceito, nunca recusado: vai para a reserva, com o CEO dono dela.
    expect(r).toMatchObject({ responsavelId: ceo.id, filaUsada: FILA_RESERVA_ID, naReserva: true });
    const lead = await m.funisRepo.buscarLead(r.leadId);
    expect(lead).toMatchObject({ responsavelId: ceo.id, naReserva: true, filaId });
    const [alerta] = eventos<DadosLeadNaReserva>(m, LEAD_NA_RESERVA);
    expect(alerta).toMatchObject({ leadId: r.leadId, filaId, filaReservaId: FILA_RESERVA_ID, motivo: "NINGUEM_DISPONIVEL" });
    // Alerta o CEO e o gestor da conta; não o gestor de outra conta nem o de afiliados.
    expect(alerta!.gestorIds.sort()).toEqual([ceo.id, gestorDaConta.id].sort());
    expect(alerta!.gestorIds).not.toContain(gestorDeOutra.id);
    expect(alerta!.gestorIds).not.toContain(gestorAfiliados.id);
    // O CEO também recebe o `LeadAtribuido` (é o responsável).
    expect(eventos<DadosLeadAtribuido>(m, LEAD_ATRIBUIDO)).toEqual([
      expect.objectContaining({ leadId: r.leadId, responsavelId: ceo.id, filaUsada: FILA_RESERVA_ID }),
    ]);
    expect(m.acesso.auditoria.registros.some((x) => x.acao === "atendimento.lead_na_reserva" && x.alvoId === r.leadId)).toBe(true);
  });

  it("fila_inativa_ou_fora_do_destino_vai_para_reserva", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a] });

    // Conta que a fila não atende (chave desviada): ninguém da carteira recebe.
    const desviado = await chegaLead(m, filaId, m.novaConta(), QUI_10H);
    expect(desviado).toMatchObject({ responsavelId: ceo.id, naReserva: true });

    const des = await m.gerenciarFilas.desativar(ceo, { filaId, requestId: REQUEST_ID });
    expect(des.ok).toBe(true);
    const inativa = await chegaLead(m, filaId, contas[0]!, QUI_10H);
    expect(inativa).toMatchObject({ responsavelId: ceo.id, filaUsada: FILA_RESERVA_ID, naReserva: true });
    expect(eventos<DadosLeadNaReserva>(m, LEAD_NA_RESERVA).map((e) => e.motivo)).toEqual([
      "FILA_FORA_DE_OPERACAO",
      "FILA_FORA_DE_OPERACAO",
    ]);
  });

  it("sem_ceo_ativo_lead_fica_na_reserva_sem_dono_e_alerta_sai", async () => {
    const { m, ceo } = await preparar();
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [] });
    await m.acesso.uow.executar(async (tx) => {
      await m.acesso.usuarios.salvar(tx, { ...ceo, estado: "INATIVO" });
      return ok(null);
    });
    const r = await chegaLead(m, filaId, contas[0]!, QUI_10H);
    expect(r).toMatchObject({ responsavelId: null, filaUsada: FILA_RESERVA_ID, naReserva: true });
    expect(await m.distribuicaoRepo.tarefaAbertaDoLead(r.leadId)).not.toBeNull();
    expect(eventos(m, LEAD_NA_RESERVA)).toHaveLength(1);
    expect(eventos(m, LEAD_ATRIBUIDO)).toHaveLength(0);
  });

  it("lead_as_22h_de_sabado_prazo_comeca_segunda_8h", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a] });

    const r = await chegaLead(m, filaId, contas[0]!, SAB_22H);

    // Aceito; ninguém disponível às 22h de sábado: reserva. O prazo começa no próximo expediente.
    expect(r.naReserva).toBe(true);
    expect(r.vencimento.toISOString()).toBe(SEG_8H30.toISOString());
    const tarefa = await m.distribuicaoRepo.tarefaAbertaDoLead(r.leadId);
    expect(tarefa).toMatchObject({ id: r.tarefaId, tipo: "PROXIMA_ACAO", estado: "ABERTA", prazoEstouradoEm: null });
    expect(tarefa!.vencimento.toISOString()).toBe(SEG_8H30.toISOString());
  });

  it("lead_ja_distribuido_nao_ganha_segunda_tarefa", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a] });
    const r = await chegaLead(m, filaId, contas[0]!, QUI_10H);
    const lead = await m.funisRepo.buscarLead(r.leadId);
    const de_novo = await m.uow.executar((tx) => m.distribuicao.atribuir(tx, lead!, QUI_10H));
    expect(de_novo.ok).toBe(false);
    if (!de_novo.ok) expect(de_novo.erro.codigo).toBe("CONFLITO");
  });
});

describe("atendimento.prazos (T1.5)", () => {
  async function leadComA(opcoes: { auto?: boolean } = {}) {
    const { m, ceo } = await preparar();
    const conta = m.novaConta();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const gestor = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [conta] });
    const { filaId } = await m.filaPronta(ceo, { membros: [a, b], contas: [conta], jornada: "COMPRADOR_PARCEIRO" });
    if (opcoes.auto) {
      const r = await m.gerenciarFilas.definirAutoRedistribuicao(ceo, { filaId, ligada: true, requestId: REQUEST_ID });
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    const lead = await chegaLead(m, filaId, conta, QUI_10H, "COMPRADOR_PARCEIRO");
    expect(lead.responsavelId).toBe(a.id);
    expect(lead.vencimento.toISOString()).toBe(QUI_10H30.toISOString());
    return { m, ceo, a, b, gestor, filaId, lead };
  }

  it("prazo_estourado_alerta_atendente_e_gestor", async () => {
    const { m, ceo, a, gestor, lead } = await leadComA();

    expect(await m.prazos.verificar(QUI_10H29)).toEqual(ok({ alertados: 0, redistribuidos: 0, falharam: 0 }));
    expect(eventos(m, PRAZO_ESTOURADO)).toHaveLength(0);

    expect(await m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 0 }));
    const [alerta] = eventos<DadosPrazoEstourado>(m, PRAZO_ESTOURADO);
    expect(alerta).toMatchObject({ tarefaId: lead.tarefaId, leadId: lead.leadId, responsavelId: a.id });
    expect(alerta!.gestorIds.sort()).toEqual([ceo.id, gestor.id].sort());

    // Uma vez por tarefa: a marca fica gravada.
    expect(await m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 0, redistribuidos: 0, falharam: 0 }));
    expect(eventos(m, PRAZO_ESTOURADO)).toHaveLength(1);
    expect((await m.distribuicaoRepo.buscarTarefa(lead.tarefaId))!.prazoEstouradoEm).toEqual(QUI_10H31);
  });

  it("auto_redistribuicao_desligada_nao_move", async () => {
    const { m, a, filaId, lead } = await leadComA();
    expect((await m.repo.buscarFila(filaId))!.autoRedistribuir).toBe(false);

    await m.prazos.verificar(QUI_10H31);

    expect((await m.funisRepo.buscarLead(lead.leadId))!.responsavelId).toBe(a.id);
    const tarefa = await m.distribuicaoRepo.tarefaAbertaDoLead(lead.leadId);
    expect(tarefa!.id).toBe(lead.tarefaId);
    expect(eventos<DadosLeadAtribuido>(m, LEAD_ATRIBUIDO).filter((e) => e.motivo !== "ATRIBUICAO_INICIAL")).toHaveLength(0);
  });

  it("auto_redistribuicao_ligada_move_para_proximo", async () => {
    const { m, a, b, filaId, lead } = await leadComA({ auto: true });

    expect(await m.prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 1, redistribuidos: 1, falharam: 0 }));

    expect((await m.funisRepo.buscarLead(lead.leadId))!.responsavelId).toBe(b.id);
    // A tarefa vencida é cancelada e outra igual abre com prazo novo (10h31 + 30 min úteis).
    expect((await m.distribuicaoRepo.buscarTarefa(lead.tarefaId))!.estado).toBe("CANCELADA");
    const nova = await m.distribuicaoRepo.tarefaAbertaDoLead(lead.leadId);
    expect(nova).toMatchObject({ tipo: "PROXIMA_ACAO", estado: "ABERTA", prazoEstouradoEm: null });
    expect(nova!.vencimento.toISOString()).toBe(new Date("2026-12-03T14:01:00.000Z").toISOString());
    const auto = eventos<DadosLeadAtribuido>(m, LEAD_ATRIBUIDO).filter((e) => e.motivo === "REDISTRIBUICAO_AUTOMATICA");
    expect(auto).toEqual([
      expect.objectContaining({ leadId: lead.leadId, responsavelId: b.id, responsavelAnteriorId: a.id, filaUsada: filaId }),
    ]);
    // Nunca volta para o mesmo: com só ele disponível, não move.
    await m.atendentes.alterarDisponibilidade(a, { disponivel: false, requestId: REQUEST_ID });
    expect(await m.prazos.verificar(new Date("2026-12-03T14:02:00.000Z"))).toEqual(ok({ alertados: 1, redistribuidos: 0, falharam: 0 }));
    expect((await m.funisRepo.buscarLead(lead.leadId))!.responsavelId).toBe(b.id);
  });

  it("auto_redistribuicao_e_da_fila_e_a_reserva_nao_liga", async () => {
    const { m, ceo } = await preparar();
    const r = await m.gerenciarFilas.definirAutoRedistribuicao(ceo, { filaId: FILA_RESERVA_ID, ligada: true, requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    const atendente = await m.acesso.semear({ perfil: "ATENDENTE" });
    const { filaId } = await m.filaPronta(ceo);
    const negado = await m.gerenciarFilas.definirAutoRedistribuicao(atendente, { filaId, ligada: true, requestId: REQUEST_ID });
    expect(negado.ok).toBe(false);
    if (!negado.ok) expect(negado.erro.codigo).toBe("SEM_PERMISSAO");
  });
});

describe("atendimento.redistribuir (T1.5)", () => {
  async function cenario() {
    const { m, ceo } = await preparar();
    const contaParceiro = m.novaConta();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const fora = await atendentePronto(m, ceo);
    const { filaId } = await m.filaPronta(ceo, { membros: [a, b], contas: [contaParceiro], jornada: "COMPRADOR_PARCEIRO" });
    const lead = await chegaLead(m, filaId, contaParceiro, QUI_10H, "COMPRADOR_PARCEIRO");
    expect(lead.responsavelId).toBe(a.id);
    return { m, ceo, a, b, fora, contaParceiro, filaId, lead };
  }

  it("redistribuir_preserva_historico", async () => {
    const { m, ceo, a, b, filaId, lead } = await cenario();

    const r = await m.distribuicao.redistribuir(lead.leadId, b.id, ceo, { requestId: REQUEST_ID });

    expect(r).toEqual(ok({ responsavelId: b.id, filaUsada: filaId, naReserva: false }));
    expect((await m.funisRepo.buscarLead(lead.leadId))!.responsavelId).toBe(b.id);
    // A tarefa aberta segue a mesma (agora do novo responsável).
    expect((await m.distribuicaoRepo.tarefaAbertaDoLead(lead.leadId))!.id).toBe(lead.tarefaId);
    // Histórico: a atribuição inicial continua registrada e a troca entra ao lado dela.
    const historico = m.acesso.auditoria.registros.filter((x) => x.alvoId === lead.leadId).map((x) => x.acao);
    expect(historico).toEqual(["atendimento.lead_atribuido", "atendimento.lead_redistribuido"]);
    const troca = m.acesso.auditoria.registros.find((x) => x.acao === "atendimento.lead_redistribuido")!;
    expect(troca).toMatchObject({ atorId: ceo.id, metadados: { responsavelAnteriorId: a.id, responsavelId: b.id, motivo: "REDISTRIBUICAO_MANUAL" } });
    expect(eventos<DadosLeadAtribuido>(m, LEAD_ATRIBUIDO)).toEqual([
      expect.objectContaining({ responsavelId: a.id, motivo: "ATRIBUICAO_INICIAL" }),
      expect.objectContaining({ responsavelId: b.id, responsavelAnteriorId: a.id, motivo: "REDISTRIBUICAO_MANUAL", atorId: ceo.id }),
    ]);
  });

  it("redistribuir_so_gestor_do_lead_e_alvo_da_carteira", async () => {
    const { m, ceo, a, b, fora, contaParceiro, lead } = await cenario();
    const gestorDaConta = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaParceiro] });
    const gestorDeOutra = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [m.novaConta()] });
    const gestorAfiliados = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });

    const codigo = async (alvo: Id, ator: Usuario) => {
      const r = await m.distribuicao.redistribuir(lead.leadId, alvo, ator, { requestId: REQUEST_ID });
      return r.ok ? "OK" : r.erro.codigo;
    };
    // Quem não é gestor deste lead: não encontrado (não revela); o responsável vê, mas não pode.
    expect(await codigo(b.id, gestorDeOutra)).toBe("NAO_ENCONTRADO");
    expect(await codigo(b.id, gestorAfiliados)).toBe("NAO_ENCONTRADO");
    expect(await codigo(b.id, a)).toBe("SEM_PERMISSAO");
    // Alvo fora da carteira da fila do lead.
    expect(await codigo(fora.id, ceo)).toBe("VALIDACAO");
    expect(await codigo(novoId(), ceo)).toBe("VALIDACAO");
    // Mesmo responsável.
    expect(await codigo(a.id, ceo)).toBe("CONFLITO");
    expect((await m.funisRepo.buscarLead(lead.leadId))!.responsavelId).toBe(a.id);
    // O gestor da conta pode; e o CEO pode puxar para a reserva.
    expect(await codigo(b.id, gestorDaConta)).toBe("OK");
    const paraCeo = await m.distribuicao.redistribuir(lead.leadId, ceo.id, ceo, { requestId: REQUEST_ID });
    expect(paraCeo).toEqual(ok({ responsavelId: ceo.id, filaUsada: FILA_RESERVA_ID, naReserva: true }));
  });

  it("gestor_de_afiliados_redistribui_lead_afiliado", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const gestorAfiliados = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a, b], jornada: "AFILIADO" });
    const lead = await chegaLead(m, filaId, contas[0]!, QUI_10H, "AFILIADO");
    const r = await m.distribuicao.redistribuir(lead.leadId, b.id, gestorAfiliados, { requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
  });
});

/**
 * Regressão (revisão da Tarefa E, correção 1): dentro de `atribuir`, `redistribuir` e da passada
 * do verificador, TODA leitura de porta recebe a transação de quem chama. Uma leitura sem `tx`
 * pega outra conexão do pool enquanto a transação segura travas (pool esgotado sob carga).
 */
describe("atendimento.distribuicao.transacao", () => {
  /** Métodos puros (sem I/O) e a listagem do verificador, feita antes de abrir as transações. */
  const SEM_IO = new Set(["podeAtender", "ehCeoAtivo", "vencidasSemAlerta"]);
  const ehTx = (x: unknown) => typeof x === "object" && x !== null && (x as { __marca?: unknown }).__marca === "Transacao";

  function espiar<T extends object>(alvo: T, nome: string, semTx: string[]): T {
    return new Proxy(alvo, {
      get(obj, chave, receptor) {
        const v = Reflect.get(obj, chave, receptor);
        if (typeof v !== "function" || typeof chave !== "string") return v;
        return (...args: unknown[]) => {
          if (!SEM_IO.has(chave) && !args.some(ehTx)) semTx.push(`${nome}.${chave}`);
          return (v as (...a: unknown[]) => unknown).apply(obj, args);
        };
      },
    });
  }

  it("leituras_de_atribuir_redistribuir_e_prazos_usam_a_transacao", async () => {
    const { m, ceo } = await preparar();
    const a = await atendentePronto(m, ceo);
    const b = await atendentePronto(m, ceo);
    const { filaId, contas } = await m.filaPronta(ceo, { membros: [a, b] });
    await m.gerenciarFilas.definirAutoRedistribuicao(ceo, { filaId, ligada: true, requestId: REQUEST_ID });

    const semTx: string[] = [];
    const deps = {
      ...m.deps,
      repo: espiar(m.deps.repo, "repo", semTx),
      funis: espiar(m.deps.funis, "funis", semTx),
      distribuicao: espiar(m.deps.distribuicao, "distribuicao", semTx),
      usuarios: espiar(m.deps.usuarios, "usuarios", semTx),
    };
    const distribuicao = new Distribuicao(deps);
    const prazos = new Prazos(deps);
    const funil = await m.funis.funilDe({ contaId: contas[0]! });
    if (!funil.ok) throw new Error("sem funil");
    const nova = () => {
      const l = novoLead({ jornada: "EMPRESA", contaId: contas[0]!, ofertaId: novoId(), filaId }, funil.valor, m.relogio);
      if (!l.ok) throw new Error("lead");
      return l.valor;
    };

    // Caminho do rodízio, caminho da reserva (22h de sábado), prazo com auto-redistribuição e manual.
    const l1 = nova();
    expect((await m.uow.executar((tx) => distribuicao.atribuir(tx, l1, QUI_10H))).ok).toBe(true);
    const l2 = nova();
    const naReserva = await m.uow.executar((tx) => distribuicao.atribuir(tx, l2, SAB_22H));
    expect(naReserva.ok && naReserva.valor.naReserva).toBe(true);
    // Reserva sem CEO na carteira: o dono vem do CEO ativo mais antigo (`primeiroCeoAtivo`).
    await m.gravar(async (tx) => {
      await m.repo.removerMembro(tx, FILA_RESERVA_ID, ceo.id);
    });
    const l3 = nova();
    const semCeoNaCarteira = await m.uow.executar((tx) => distribuicao.atribuir(tx, l3, SAB_22H));
    expect(semCeoNaCarteira.ok && semCeoNaCarteira.valor.responsavelId).toBe(ceo.id);
    expect(await prazos.verificar(QUI_10H31)).toEqual(ok({ alertados: 1, redistribuidos: 1, falharam: 0 }));
    expect((await distribuicao.redistribuir(l1.id, a.id, ceo, { requestId: REQUEST_ID })).ok).toBe(true);

    expect(semTx).toEqual([]);
  });
});
