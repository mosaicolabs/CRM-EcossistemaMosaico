import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import type { Perfil, Usuario } from "../../src/modules/acesso/index.js";
import {
  EntradaDeLeads,
  FUNIL_PADRAO_ID,
  PRAZO_ESTOURADO,
  type DetalhesDoLead,
  type Etapa,
  type Jornada,
} from "../../src/modules/atendimento/index.js";
import { criarMundoAtendimento, INICIO, REQUEST_ID, SEG_A_SEX_8_18 } from "./mundo.js";

type Mundo = ReturnType<typeof criarMundoAtendimento>;
const CTX = { requestId: REQUEST_ID };
const UMA_HORA = 60 * 60 * 1000;

async function preparar() {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const semeado = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  return { m, ceo, entradas: new EntradaDeLeads(m.deps) };
}

async function atendentePronto(m: Mundo, ceo: Usuario, perfil: Perfil = "ATENDENTE", contas: Id[] = []) {
  const u = await m.acesso.semear({ perfil, contas });
  const h = await m.atendentes.definirHorarioTrabalho(ceo, { usuarioId: u.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
  if (!h.ok) throw new Error(h.erro.mensagem);
  const d = await m.atendentes.alterarDisponibilidade(u, { disponivel: true, requestId: REQUEST_ID });
  if (!d.ok) throw new Error(d.erro.mensagem);
  return u;
}

/** EXEMPLO FICTÍCIO: dados de jornada só para teste. */
function detalhes(jornada: Jornada, morno = false): DetalhesDoLead {
  if (jornada === "AFILIADO") {
    return {
      jornada,
      nome: "Pessoa Exemplo",
      cidade: "Cidade Exemplo",
      uf: "RJ",
      vendas: "sim",
      segmentos: ["servicos"],
      frente: "contabilidade",
      pagamento: "pix",
      comoConheceu: "instagram",
      indicacao: null,
      interesse: morno ? { produto: "contabilidade", origem: "seu-produto", em: INICIO } : null,
    };
  }
  if (jornada === "EMPRESA") {
    return { jornada, nome: "Pessoa Exemplo", empresa: "Empresa Exemplo", servico: "diagnostico-de-vendas", objetivo: "Objetivo de teste" };
  }
  return { jornada, nome: "Pessoa Exemplo", respostas: null };
}

/** Um lead chega pela captação (contato, histórico, distribuição), como a porta pública faz. */
async function chega(
  m: Mundo,
  entradas: EntradaDeLeads<Usuario>,
  r: { filaId: Id; contaId: Id; jornada?: Jornada; telefone?: string; morno?: boolean },
) {
  const jornada = r.jornada ?? "EMPRESA";
  const res = await m.uow.executar((tx) =>
    entradas.registrar(
      tx,
      {
        contaId: r.contaId,
        ofertaId: novoId(),
        campanhaId: null,
        nichoId: null,
        filaId: r.filaId,
        contato: { telefone: r.telefone ?? `219${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, email: null },
        detalhes: detalhes(jornada, r.morno),
        referenciaId: novoId(),
      },
      m.relogio.agora(),
      CTX,
    ),
  );
  if (!res.ok) throw new Error(res.erro.mensagem);
  const lead = await m.funisRepo.buscarLead(res.valor.leadId);
  const tarefa = await m.distribuicaoRepo.tarefaAbertaDoLead(res.valor.leadId);
  return { lead: lead!, tarefa: tarefa!, possivelMesmoContato: res.valor.possivelMesmoContato };
}

/** Fila pronta (EXEMPLO FICTÍCIO) com um atendente disponível; devolve um lead distribuído a ele. */
async function cenario(jornada: Jornada = "EMPRESA") {
  const base = await preparar();
  const { m, ceo, entradas } = base;
  const atendente = await atendentePronto(m, ceo);
  const fila = await m.filaPronta(ceo, { jornada, membros: [atendente] });
  const contaId = fila.contas[0]!;
  const { lead, tarefa } = await chega(m, entradas, { filaId: fila.filaId, contaId, jornada });
  return { ...base, atendente, fila, contaId, lead, tarefa };
}

const etapaDe = async (m: Mundo, categoria: Etapa["categoriaBase"]) => {
  const f = await m.funisRepo.buscarFunil(FUNIL_PADRAO_ID);
  return f!.etapas.find((e) => e.categoriaBase === categoria)!;
};
const daquiA = (m: Mundo, ms: number) => new Date(m.relogio.agora().getTime() + ms);

describe("atendimento.trabalho (T1.6)", () => {
  it("concluir_sem_proxima_em_lead_aberto_falha", async () => {
    const { m, atendente, lead, tarefa } = await cenario();
    const r = await m.tarefas.concluir(tarefa.id, {}, atendente, CTX);
    expect(!r.ok && r.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "proxima" } });
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("ABERTA");

    // Próxima inválida também não conclui (vencimento no passado, descrição vazia).
    for (const proxima of [
      { descricao: "Ligar de novo", vencimento: daquiA(m, -UMA_HORA) },
      { descricao: "   ", vencimento: daquiA(m, UMA_HORA) },
    ]) {
      const inv = await m.tarefas.concluir(tarefa.id, { proxima }, atendente, CTX);
      expect(!inv.ok && inv.erro.codigo).toBe("VALIDACAO");
    }
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("ABERTA");

    // Com a próxima: a atual fica CONCLUIDA e a próxima é a única ABERTA.
    const ok = await m.tarefas.concluir(tarefa.id, { proxima: { descricao: "Enviar proposta", vencimento: daquiA(m, UMA_HORA) } }, atendente, CTX);
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.valor.concluida).toMatchObject({ id: tarefa.id, estado: "CONCLUIDA" });
    expect(ok.valor.proxima).toMatchObject({ leadId: lead.id, estado: "ABERTA", tipo: "PROXIMA_ACAO", descricao: "Enviar proposta" });
    expect((await m.distribuicaoRepo.tarefaAbertaDoLead(lead.id))?.id).toBe(ok.valor.proxima!.id);
    // Concluir de novo: conflito.
    const deNovo = await m.tarefas.concluir(tarefa.id, { proxima: { descricao: "x", vencimento: daquiA(m, UMA_HORA) } }, atendente, CTX);
    expect(!deNovo.ok && deNovo.erro.codigo).toBe("CONFLITO");
    // Auditoria só com ids e enums (sem a descrição).
    const aud = m.acesso.auditoria.registros.filter((a) => a.acao === "atendimento.tarefa_concluida");
    expect(aud).toHaveLength(1);
    expect(JSON.stringify(aud)).not.toContain("proposta");
  });

  it("lead_ganho_ou_perdido_nao_exige_proxima", async () => {
    const { m, atendente, lead, tarefa } = await cenario();
    const perdido = await etapaDe(m, "PERDIDO");
    // Encerrar pela conclusão: PERDIDO exige motivo; com motivo, conclui sem próxima e encerra.
    const semMotivo = await m.tarefas.concluir(tarefa.id, { encerramento: { etapaId: perdido.id } }, atendente, CTX);
    expect(!semMotivo.ok && semMotivo.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "motivo" } });
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("ABERTA");
    const andamento = await etapaDe(m, "EM_ANDAMENTO");
    const naoFecha = await m.tarefas.concluir(tarefa.id, { encerramento: { etapaId: andamento.id } }, atendente, CTX);
    expect(!naoFecha.ok && naoFecha.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "encerramento.etapaId" } });

    const r = await m.tarefas.concluir(tarefa.id, { encerramento: { etapaId: perdido.id, motivo: "Sem orçamento" } }, atendente, CTX);
    expect(r.ok && r.valor.proxima).toBeNull();
    expect((await m.funisRepo.buscarLead(lead.id))?.etapaId).toBe(perdido.id);
    expect(await m.distribuicaoRepo.tarefaAbertaDoLead(lead.id)).toBeNull();
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("CONCLUIDA");

    // Lead GANHO com uma tarefa que sobrou aberta (dado antigo): conclui sem próxima; próxima é recusada.
    const outro = await cenario();
    const ganho = await etapaDe(outro.m, "GANHO");
    await outro.m.gravar((tx) => outro.m.funisRepo.salvarLead(tx, { ...outro.lead, etapaId: ganho.id }));
    const comProxima = await outro.m.tarefas.concluir(
      outro.tarefa.id,
      { proxima: { descricao: "x", vencimento: daquiA(outro.m, UMA_HORA) } },
      outro.atendente,
      CTX,
    );
    expect(!comProxima.ok && comProxima.erro.codigo).toBe("CONFLITO");
    const semNada = await outro.m.tarefas.concluir(outro.tarefa.id, {}, outro.atendente, CTX);
    expect(semNada.ok && semNada.valor).toMatchObject({ concluida: { estado: "CONCLUIDA" }, proxima: null });
  });

  it("mover_para_ganho_ou_perdido_cancela_a_tarefa_aberta_e_reabrir_exige_proxima", async () => {
    const { m, atendente, lead, tarefa } = await cenario();
    const ganho = await etapaDe(m, "GANHO");
    const r = await m.etapas.mover(lead.id, ganho.id, atendente, undefined, CTX);
    expect(r.ok && r.valor.estado).toBe("GANHO");
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("CANCELADA");
    expect(await m.distribuicaoRepo.tarefaAbertaDoLead(lead.id)).toBeNull();

    const andamento = await etapaDe(m, "EM_ANDAMENTO");
    const sem = await m.etapas.mover(lead.id, andamento.id, atendente, undefined, CTX);
    expect(!sem.ok && sem.erro).toMatchObject({ codigo: "VALIDACAO", detalhes: { campo: "proxima" } });
    const com = await m.etapas.mover(lead.id, andamento.id, atendente, undefined, {
      ...CTX,
      proxima: { descricao: "Retomar", vencimento: daquiA(m, UMA_HORA) },
    });
    expect(com.ok).toBe(true);
    expect((await m.distribuicaoRepo.tarefaAbertaDoLead(lead.id))?.descricao).toBe("Retomar");
  });

  it("prazo_nao_alerta_lead_encerrado", async () => {
    const { m, lead, tarefa } = await cenario();
    const perdido = await etapaDe(m, "PERDIDO");
    // Dado antigo: lead PERDIDO com a tarefa ainda aberta (antes de o encerramento fechar a tarefa).
    await m.gravar((tx) => m.funisRepo.salvarLead(tx, { ...lead, etapaId: perdido.id, motivoPerda: "x" }));
    const r = await m.prazos.verificar(daquiA(m, 24 * UMA_HORA));
    expect(r.ok && r.valor.alertados).toBe(0);
    expect(m.outbox.eventos.filter((e) => e.tipo === PRAZO_ESTOURADO)).toHaveLength(0);
    // A tarefa que sobrou é cancelada (não volta a cada passada).
    expect((await m.distribuicaoRepo.buscarTarefa(tarefa.id))?.estado).toBe("CANCELADA");
  });

  it("linha_do_tempo_ordena_todos_os_tipos", async () => {
    const { m, ceo, entradas, atendente, fila, contaId, lead, tarefa } = await cenario();
    const outro = await atendentePronto(m, ceo);
    const membro = await m.gerenciarFilas.adicionarMembro(ceo, { filaId: fila.filaId, usuarioId: outro.id, requestId: REQUEST_ID });
    expect(membro.ok).toBe(true);
    const telefone = (await m.trabalhoRepo.dadosDoLead(lead.id)).contato!.telefone!;

    m.relogio.avancar(60_000);
    await chega(m, entradas, { filaId: fila.filaId, contaId, telefone: telefone.slice(2) }); // reenvio → histórico
    m.relogio.avancar(60_000);
    expect((await m.notas.adicionar(lead.id, "Pediu retorno à tarde", atendente, CTX)).ok).toBe(true);
    m.relogio.avancar(60_000);
    const andamento = await etapaDe(m, "EM_ANDAMENTO");
    expect((await m.etapas.mover(lead.id, andamento.id, atendente, undefined, CTX)).ok).toBe(true);
    m.relogio.avancar(60_000);
    expect((await m.tarefas.concluir(tarefa.id, { proxima: { descricao: "Ligar", vencimento: daquiA(m, UMA_HORA) } }, atendente, CTX)).ok).toBe(true);
    m.relogio.avancar(60_000);
    expect((await m.distribuicao.redistribuir(lead.id, outro.id, ceo, CTX)).ok).toBe(true);

    const linha = await m.linha.do(lead.id, ceo);
    expect(linha.ok).toBe(true);
    if (!linha.ok) return;
    expect(linha.valor.map((i) => i.tipo)).toEqual([
      "RECEBIDO",
      "ATRIBUICAO",
      "TAREFA_CRIADA",
      "REENVIO",
      "NOTA",
      "ETAPA",
      "TAREFA_CONCLUIDA",
      "TAREFA_CRIADA",
      "REDISTRIBUICAO",
    ]);
    const instantes = linha.valor.map((i) => i.em.getTime());
    expect([...instantes].sort((a, b) => a - b)).toEqual(instantes);
    expect(linha.valor.find((i) => i.tipo === "ATRIBUICAO")).toMatchObject({ responsavelId: atendente.id, filaId: fila.filaId });
    expect(linha.valor.find((i) => i.tipo === "REDISTRIBUICAO")).toMatchObject({
      responsavelId: outro.id,
      responsavelAnteriorId: atendente.id,
      atorId: ceo.id,
    });
    // A nota (texto livre) nunca vai para a auditoria nem para eventos.
    expect(JSON.stringify([m.acesso.auditoria.registros, m.outbox.eventos])).not.toContain("retorno à tarde");
  });

  it("atendente_nao_ve_lead_de_fila_alheia", async () => {
    const { m, ceo, entradas, atendente, lead } = await cenario();
    const estranho = await atendentePronto(m, ceo);
    const outraFila = await m.filaPronta(ceo, { membros: [estranho] });
    const doEstranho = await chega(m, entradas, { filaId: outraFila.filaId, contaId: outraFila.contas[0]! });
    // Colega da mesma fila (fora do rodízio por estar indisponível) enxerga, mas não mexe.
    const colega = await m.acesso.semear({ perfil: "ATENDENTE" });
    await m.gerenciarFilas.adicionarMembro(ceo, { filaId: lead.filaId!, usuarioId: colega.id, requestId: REQUEST_ID });

    const lista = await m.leads.listar(atendente, {}, { limite: 50, deslocamento: 0 }, m.relogio.agora());
    expect(lista.ok && lista.valor.itens.map((l) => l.id)).toEqual([lead.id]);
    expect(lista.ok && lista.valor.total).toBe(1);

    for (const r of [
      await m.leads.ficha(doEstranho.lead.id, atendente, CTX, m.relogio.agora()),
      await m.linha.do(doEstranho.lead.id, atendente),
      await m.notas.adicionar(doEstranho.lead.id, "x", atendente, CTX),
      await m.etapas.mover(doEstranho.lead.id, (await etapaDe(m, "EM_ANDAMENTO")).id, atendente, undefined, CTX),
      await m.distribuicao.redistribuir(doEstranho.lead.id, atendente.id, atendente, CTX),
    ]) {
      expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    }
    const concluir = await m.tarefas.concluir(doEstranho.tarefa.id, {}, atendente, CTX);
    expect(!concluir.ok && concluir.erro.codigo).toBe("NAO_ENCONTRADO");

    expect((await m.leads.ficha(lead.id, colega, CTX, m.relogio.agora())).ok).toBe(true);
    const mexer = await m.notas.adicionar(lead.id, "x", colega, CTX);
    expect(!mexer.ok && mexer.erro.codigo).toBe("SEM_PERMISSAO");
    // A reserva é do CEO: o atendente da fila não vê lead que foi para a reserva.
    await m.gravar((tx) => m.funisRepo.salvarLead(tx, { ...lead, responsavelId: ceo.id, naReserva: true }));
    const depois = await m.leads.listar(colega, {}, { limite: 50, deslocamento: 0 }, m.relogio.agora());
    expect(depois.ok && depois.valor.total).toBe(0);
  });

  it("lead_alheio_responde_nao_encontrado", async () => {
    const { m, ceo, lead, tarefa } = await cenario("AFILIADO");
    const gestorAfiliados = await m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const deEmpresa = await cenario("EMPRESA");
    // Gestor de afiliados vê AFILIADO; lead de EMPRESA (em outro mundo, mesmo id inexistente aqui) não.
    expect((await m.leads.ficha(lead.id, gestorAfiliados, CTX, m.relogio.agora())).ok).toBe(true);
    for (const id of [deEmpresa.lead.id, novoId()]) {
      const r = await m.leads.ficha(id, ceo, CTX, m.relogio.agora());
      expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    }
    const gestorEmpresa = await deEmpresa.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const r = await deEmpresa.m.leads.ficha(deEmpresa.lead.id, gestorEmpresa, CTX, deEmpresa.m.relogio.agora());
    expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    // A mesma resposta de um lead inexistente: não revela que existe.
    const inexistente = await deEmpresa.m.leads.ficha(novoId(), gestorEmpresa, CTX, deEmpresa.m.relogio.agora());
    expect(!inexistente.ok && inexistente.erro).toEqual(!r.ok && r.erro);
    const tarefaInexistente = await m.tarefas.concluir(novoId(), {}, ceo, CTX);
    expect(!tarefaInexistente.ok && tarefaInexistente.erro.codigo).toBe("NAO_ENCONTRADO");
    expect(tarefa.leadId).toBe(lead.id);
  });

  it("gestor_parceiro_nao_ve_conta_fora_da_carteira", async () => {
    const { m, ceo, entradas, lead, contaId } = await cenario("COMPRADOR_PARCEIRO");
    const outra = await m.filaPronta(ceo, { jornada: "COMPRADOR_PARCEIRO", membros: [await atendentePronto(m, ceo)] });
    const deFora = await chega(m, entradas, { filaId: outra.filaId, contaId: outra.contas[0]!, jornada: "COMPRADOR_PARCEIRO" });
    const gestor = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaId] });

    const lista = await m.leads.listar(gestor, {}, { limite: 50, deslocamento: 0 }, m.relogio.agora());
    expect(lista.ok && lista.valor.itens.map((l) => l.id)).toEqual([lead.id]);
    // Filtro por conta fora da carteira: lista vazia (o filtro nunca amplia a visibilidade).
    const filtrada = await m.leads.listar(gestor, { contaId: outra.contas[0]! }, { limite: 50, deslocamento: 0 }, m.relogio.agora());
    expect(filtrada.ok && filtrada.valor.total).toBe(0);
    for (const r of [
      await m.leads.ficha(deFora.lead.id, gestor, CTX, m.relogio.agora()),
      await m.linha.do(deFora.lead.id, gestor),
      await m.distribuicao.redistribuir(deFora.lead.id, ceo.id, gestor, CTX),
    ]) {
      expect(!r.ok && r.erro.codigo).toBe("NAO_ENCONTRADO");
    }
    // Na conta dele, o gestor mexe (nota) mesmo sem ser o responsável.
    expect((await m.notas.adicionar(lead.id, "Acompanhar", gestor, CTX)).ok).toBe(true);
  });

  it("gestor_parceiro_sem_conta_recebe_sem_permissao", async () => {
    const { m, lead, tarefa } = await cenario("COMPRADOR_PARCEIRO");
    const gestor = await m.acesso.semear({ perfil: "GESTOR_PARCEIRO" });
    for (const r of [
      await m.leads.listar(gestor, {}, { limite: 10, deslocamento: 0 }, m.relogio.agora()),
      await m.leads.ficha(lead.id, gestor, CTX, m.relogio.agora()),
      await m.linha.do(lead.id, gestor),
      await m.notas.adicionar(lead.id, "x", gestor, CTX),
      await m.tarefas.concluir(tarefa.id, {}, gestor, CTX),
      await m.tarefas.minhasDoDia(gestor, m.relogio.agora()),
    ]) {
      expect(!r.ok && r.erro.codigo).toBe("SEM_PERMISSAO");
    }
  });

  it("minhas_tarefas_inclui_vencidas", async () => {
    const { m, ceo, entradas, atendente, fila, contaId, lead, tarefa } = await cenario();
    // Quinta 09h SP: a tarefa inicial vence 09h30. Avança para sexta 10h: ela venceu ontem.
    m.relogio.avancar(25 * UMA_HORA);
    const hoje = m.relogio.agora();
    // Uma tarefa de hoje às 17h (SP) e uma de amanhã (fora do dia).
    const segundo = await chega(m, entradas, { filaId: fila.filaId, contaId });
    const terceiro = await chega(m, entradas, { filaId: fila.filaId, contaId });
    const venceHoje = new Date("2026-12-04T20:00:00.000Z"); // sexta 17h em São Paulo
    const venceAmanha = new Date("2026-12-05T03:30:00.000Z"); // sábado 00h30 em São Paulo
    expect((await m.tarefas.concluir(segundo.tarefa.id, { proxima: { descricao: "Hoje", vencimento: venceHoje } }, atendente, CTX)).ok).toBe(true);
    expect((await m.tarefas.concluir(terceiro.tarefa.id, { proxima: { descricao: "Amanhã", vencimento: venceAmanha } }, atendente, CTX)).ok).toBe(true);
    // Lead de outro responsável (tarefa vencendo hoje) não entra.
    const quarto = await chega(m, entradas, { filaId: fila.filaId, contaId });
    const deOutro = await m.acesso.semear({ perfil: "ATENDENTE" });
    await m.gravar((tx) => m.funisRepo.salvarLead(tx, { ...quarto.lead, responsavelId: deOutro.id }));

    const r = await m.tarefas.minhasDoDia(atendente, hoje);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.itens.map((i) => i.tarefa.descricao)).toEqual([tarefa.descricao, "Hoje"]);
    expect(r.valor.itens[0]).toMatchObject({ lead: { id: lead.id }, tarefa: { prazoEstourado: true } });
    expect(r.valor.itens[1]!.tarefa.prazoEstourado).toBe(false);
    // O CEO não tem tarefas dele aqui.
    const doCeo = await m.tarefas.minhasDoDia(ceo, hoje);
    expect(doCeo.ok && doCeo.valor.total).toBe(0);
  });

  it("fila_filtra_por_etapa_prazo_morno_e_responsavel", async () => {
    const { m, ceo, entradas, atendente, fila, contaId, lead } = await cenario("AFILIADO");
    const morno = await chega(m, entradas, { filaId: fila.filaId, contaId, jornada: "AFILIADO", morno: true });
    const andamento = await etapaDe(m, "EM_ANDAMENTO");
    expect((await m.etapas.mover(morno.lead.id, andamento.id, atendente, undefined, CTX)).ok).toBe(true);
    const listar = async (f: Parameters<Mundo["leads"]["listar"]>[1], instante = m.relogio.agora()) => {
      const r = await m.leads.listar(ceo, f, { limite: 50, deslocamento: 0 }, instante);
      if (!r.ok) throw new Error(r.erro.mensagem);
      return r.valor.itens.map((l) => l.id).sort();
    };
    expect(await listar({ morno: true })).toEqual([morno.lead.id]);
    expect(await listar({ morno: false })).toEqual([lead.id]);
    expect(await listar({ etapaId: andamento.id })).toEqual([morno.lead.id]);
    expect(await listar({ jornada: "EMPRESA" })).toEqual([]);
    expect(await listar({ responsavelId: atendente.id })).toEqual([lead.id, morno.lead.id].sort());
    expect(await listar({ prazoEstourado: true })).toEqual([]);
    expect(await listar({ prazoEstourado: true }, daquiA(m, 2 * UMA_HORA))).toEqual([lead.id, morno.lead.id].sort());
    expect(await listar({ naReserva: true })).toEqual([]);
    // Paginação.
    const pagina = await m.leads.listar(ceo, {}, { limite: 1, deslocamento: 1 }, m.relogio.agora());
    expect(pagina.ok && [pagina.valor.itens.length, pagina.valor.total]).toEqual([1, 2]);
    // Resumo traz nome e o sinal morno.
    const ficha = await m.leads.ficha(morno.lead.id, ceo, CTX, m.relogio.agora());
    expect(ficha.ok && ficha.valor.lead).toMatchObject({ morno: true, nome: "Pessoa Exemplo", estado: "ABERTO" });
  });

  it("possivel_mesmo_contato_mostra_id_so_se_o_leitor_enxerga_o_outro", async () => {
    const { m, ceo, entradas, atendente, fila, contaId, lead } = await cenario("EMPRESA");
    const telefone = (await m.trabalhoRepo.dadosDoLead(lead.id)).contato!.telefone!.slice(2);
    const filaAfiliado = await m.filaPronta(ceo, { jornada: "AFILIADO", membros: [await atendentePronto(m, ceo)] });
    const outro = await chega(m, entradas, { filaId: filaAfiliado.filaId, contaId: filaAfiliado.contas[0]!, jornada: "AFILIADO", telefone });
    expect(outro.possivelMesmoContato).toEqual([lead.id]);
    void contaId;
    void fila;

    const peloCeo = await m.leads.ficha(lead.id, ceo, CTX, m.relogio.agora());
    expect(peloCeo.ok && peloCeo.valor.possivelMesmoContato).toEqual({ visiveis: [outro.lead.id], haOutrosRelacionados: false });
    const peloAtendente = await m.leads.ficha(lead.id, atendente, CTX, m.relogio.agora());
    expect(peloAtendente.ok && peloAtendente.valor.possivelMesmoContato).toEqual({ visiveis: [], haOutrosRelacionados: true });
    // Nunca funde: os dois seguem registros separados.
    expect(await m.funisRepo.buscarLead(outro.lead.id)).not.toBeNull();
    // A leitura da ficha fica na auditoria (só ids).
    const vistas = m.acesso.auditoria.registros.filter((a) => a.acao === "atendimento.lead_visualizado");
    expect(vistas).toHaveLength(2);
    expect(JSON.stringify(vistas)).not.toContain(telefone);
  });
});
