import { novoId, type Id } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  respostaConclusaoTarefa,
  respostaFichaLead,
  respostaFunil,
  respostaLinhaDoTempo,
  respostaListaLeads,
  respostaMinhasTarefas,
  respostaNota,
  respostaRotulosDaFila,
} from "@mosaico-crm/contracts";
import { EntradaDeLeads, FUNIL_PADRAO_ID } from "../../src/modules/atendimento/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";
import { REQUEST_ID, SEG_A_SEX_8_18 } from "./mundo.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/atendimento";
/** EXEMPLO FICTÍCIO: telefone e nome de teste, que não podem aparecer no log. */
const TELEFONE = "21988887777";
const NOME = "Pessoa Exemplo Http";
const NOTA = "Pediu retorno depois do almoço";

/** CEO, atendente na fila (EXEMPLO FICTÍCIO) e um lead distribuído a ele pela entrada do atendimento. */
async function ambiente() {
  const amb = await criarAmbienteHttp();
  const m = amb.atendimento;
  const ceo = await amb.entrar("CEO", "tok-ceo");
  const at = await amb.entrar("ATENDENTE", "tok-at");
  await amb.entrar("ATENDENTE", "tok-alheio");
  const semeado = await m.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  await m.atendentes.definirHorarioTrabalho(ceo, { usuarioId: at.id, intervalos: SEG_A_SEX_8_18, requestId: REQUEST_ID });
  await m.atendentes.alterarDisponibilidade(at, { disponivel: true, requestId: REQUEST_ID });
  const fila = await m.filaPronta(ceo, { membros: [at] });
  const contaId = fila.contas[0]!;
  const r = await m.uow.executar((tx) =>
    new EntradaDeLeads(m.deps).registrar(
      tx,
      {
        contaId,
        ofertaId: novoId(),
        campanhaId: null,
        nichoId: null,
        filaId: fila.filaId,
        contato: { telefone: TELEFONE, email: null },
        detalhes: { jornada: "EMPRESA", nome: NOME, empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" },
        referenciaId: novoId(),
      },
      m.relogio.agora(),
      { requestId: REQUEST_ID },
    ),
  );
  if (!r.ok) throw new Error(r.erro.mensagem);
  const tarefa = await m.distribuicaoRepo.tarefaAbertaDoLead(r.valor.leadId);
  // Gestor de parceiro sem conta e com outra conta (o `entrar` não dá conta: semeia direto).
  const semConta = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO" });
  amb.mundo.identidade.aceitarToken("tok-gp-sem", { idExterno: semConta.idExterno!, emailVerificado: null });
  const outraConta = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [novoId()] });
  amb.mundo.identidade.aceitarToken("tok-gp-outra", { idExterno: outraConta.idExterno!, emailVerificado: null });
  return { ...amb, ceo, at, contaId, leadId: r.valor.leadId as Id, tarefaId: tarefa!.id };
}

describe("atendimento.trabalho.http (T1.6)", () => {
  it("sem_token_401", async () => {
    const { app } = await criarAmbienteHttp();
    for (const [metodo, url] of [
      ["get", `${BASE}/leads`],
      ["get", `${BASE}/leads/${novoId()}`],
      ["get", `${BASE}/leads/${novoId()}/linha-do-tempo`],
      ["get", `${BASE}/leads/${novoId()}/funil`],
      ["get", `${BASE}/rotulos-da-fila`],
      ["post", `${BASE}/leads/${novoId()}/notas`],
      ["post", `${BASE}/tarefas/${novoId()}/concluir`],
      ["get", `${BASE}/tarefas/minhas-do-dia`],
    ] as const) {
      expect((await request(app)[metodo](url)).status).toBe(401);
    }
  });

  it("fluxo_do_atendente_com_contratos_e_visibilidade", async () => {
    const amb = await ambiente();
    const { app, leadId, tarefaId } = amb;

    const lista = await request(app).get(`${BASE}/leads?jornada=EMPRESA&prazoEstourado=false`).set(auth("tok-at"));
    expect(lista.status).toBe(200);
    expect(lista.headers["cache-control"]).toBe("no-store");
    const corpoLista = respostaListaLeads.parse(lista.body);
    expect(corpoLista.itens.map((l) => l.id)).toEqual([leadId]);
    expect(corpoLista.itens[0]).toMatchObject({ nome: NOME, estado: "ABERTO", morno: false });

    const ficha = await request(app).get(`${BASE}/leads/${leadId}`).set(auth("tok-at"));
    expect(ficha.status).toBe(200);
    const corpoFicha = respostaFichaLead.parse(ficha.body);
    expect(corpoFicha.contato?.telefone).toBe(`55${TELEFONE}`);
    expect(corpoFicha.tarefaAberta?.id).toBe(tarefaId);

    amb.atendimento.relogio.avancar(60_000);
    const nota = await request(app).post(`${BASE}/leads/${leadId}/notas`).set(auth("tok-at")).send({ texto: NOTA });
    expect(nota.status).toBe(201);
    respostaNota.parse(nota.body);

    amb.atendimento.relogio.avancar(60_000);
    const semProxima = await request(app).post(`${BASE}/tarefas/${tarefaId}/concluir`).set(auth("tok-at")).send({});
    expect(semProxima.status).toBe(400);
    expect(semProxima.body.erro.detalhes).toEqual({ campo: "proxima" });
    const vencimento = new Date(amb.atendimento.relogio.agora().getTime() + 3_600_000).toISOString();
    const concluida = await request(app)
      .post(`${BASE}/tarefas/${tarefaId}/concluir`)
      .set(auth("tok-at"))
      .send({ proxima: { descricao: "Enviar proposta", vencimento } });
    expect(concluida.status).toBe(200);
    const corpoConclusao = respostaConclusaoTarefa.parse(concluida.body);
    expect(corpoConclusao.proxima).toMatchObject({ descricao: "Enviar proposta", estado: "ABERTA" });

    const linha = await request(app).get(`${BASE}/leads/${leadId}/linha-do-tempo`).set(auth("tok-at"));
    expect(linha.status).toBe(200);
    const corpoLinha = respostaLinhaDoTempo.parse(linha.body);
    expect(corpoLinha.itens.map((i) => i.tipo)).toEqual([
      "RECEBIDO",
      "ATRIBUICAO",
      "TAREFA_CRIADA",
      "NOTA",
      "TAREFA_CONCLUIDA",
      "TAREFA_CRIADA",
    ]);
    expect(corpoLinha.itens.find((i) => i.tipo === "TAREFA_CRIADA")?.vencimento).toMatch(/Z$/);

    const minhas = await request(app).get(`${BASE}/tarefas/minhas-do-dia`).set(auth("tok-at"));
    expect(minhas.status).toBe(200);
    expect(respostaMinhasTarefas.parse(minhas.body).itens.map((i) => i.lead.id)).toEqual([leadId]);

    // Encerrar pela conclusão (GANHO), sem próxima.
    const ganho = (await amb.atendimento.funisRepo.buscarFunil(FUNIL_PADRAO_ID))!.etapas.find((e) => e.categoriaBase === "GANHO")!;
    const fechada = await request(app)
      .post(`${BASE}/tarefas/${corpoConclusao.proxima!.id}/concluir`)
      .set(auth("tok-at"))
      .send({ encerramento: { etapaId: ganho.id } });
    expect(fechada.status).toBe(200);
    expect(fechada.body.proxima).toBeNull();

    // Log: só o modelo da rota; nada de id cru, telefone, nome ou nota.
    const log = amb.linhasDeLog.join("\n");
    expect(log).toContain(`${BASE}/leads/:id/notas`);
    for (const proibido of [leadId, TELEFONE, NOME, NOTA, "Enviar proposta"]) expect(log).not.toContain(proibido);
  });

  it("lead_alheio_404_e_gestor_parceiro_sem_conta_403", async () => {
    const { app, leadId, tarefaId } = await ambiente();
    const alvos = [
      ["get", `${BASE}/leads/${leadId}`, undefined],
      ["get", `${BASE}/leads/${leadId}/linha-do-tempo`, undefined],
      ["get", `${BASE}/leads/${leadId}/funil`, undefined],
      ["post", `${BASE}/leads/${leadId}/notas`, { texto: "x" }],
      ["post", `${BASE}/tarefas/${tarefaId}/concluir`, {}],
      ["post", `${BASE}/leads/${leadId}/etapa`, { etapaId: novoId() }],
    ] as const;
    for (const token of ["tok-alheio", "tok-gp-outra"]) {
      for (const [metodo, url, corpo] of alvos) {
        const r = await request(app)[metodo](url).set(auth(token)).send(corpo);
        expect(r.status, `${token} ${url}`).toBe(404);
      }
      const lista = await request(app).get(`${BASE}/leads`).set(auth(token));
      expect(lista.body.total).toBe(0);
    }
    // O inexistente responde igual ao alheio.
    const inexistente = await request(app).get(`${BASE}/leads/${novoId()}`).set(auth("tok-alheio"));
    expect(inexistente.status).toBe(404);

    for (const [metodo, url, corpo] of [...alvos, ["get", `${BASE}/leads`, undefined], ["get", `${BASE}/tarefas/minhas-do-dia`, undefined]] as const) {
      const r = await request(app)[metodo](url).set(auth("tok-gp-sem")).send(corpo);
      expect(r.status, url).toBe(403);
    }
  });

  it("rotulos_da_fila_so_dentro_da_visibilidade", async () => {
    const amb = await ambiente();
    const { app, ceo, contaId } = amb;
    const m = amb.atendimento;
    // Um lead AFILIADO noutra conta (EXEMPLO FICTÍCIO), fora da fila do atendente.
    const filaAfiliado = await m.filaPronta(ceo, { jornada: "AFILIADO", membros: [] });
    const contaAfiliado = filaAfiliado.contas[0]!;
    const campanhaId = novoId();
    const r = await m.uow.executar((tx) =>
      new EntradaDeLeads(m.deps).registrar(
        tx,
        {
          contaId: contaAfiliado,
          ofertaId: novoId(),
          campanhaId,
          nichoId: null,
          filaId: filaAfiliado.filaId,
          contato: { telefone: "21977776666", email: null },
          detalhes: {
            jornada: "AFILIADO",
            nome: "Afiliado Exemplo",
            cidade: "Cidade Exemplo",
            uf: "RJ",
            vendas: "atual",
            segmentos: [],
            frente: "radio",
            pagamento: "mei",
            comoConheceu: "indicacao",
            indicacao: null,
            interesse: null,
          },
          referenciaId: novoId(),
        },
        m.relogio.agora(),
        { requestId: REQUEST_ID },
      ),
    );
    if (!r.ok) throw new Error(r.erro.mensagem);
    m.nomesCatalogo.contas.set(contaId, "Conta Empresa Exemplo");
    m.nomesCatalogo.contas.set(contaAfiliado, "Conta Afiliado Exemplo");
    m.nomesCatalogo.campanhas.set(campanhaId, "Campanha Exemplo");
    const gp = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaId, novoId()] });
    amb.mundo.identidade.aceitarToken("tok-gp", { idExterno: gp.idExterno!, emailVerificado: null });
    await amb.entrar("GESTOR_AFILIADOS", "tok-ga");

    const pedir = async (token: string) => {
      const res = await request(app).get(`${BASE}/rotulos-da-fila`).set(auth(token));
      expect(res.status, token).toBe(200);
      expect(res.headers["cache-control"]).toBe("no-store");
      return respostaRotulosDaFila.parse(res.body);
    };
    const nomes = (l: { nome: string }[]) => l.map((x) => x.nome);

    const at = await pedir("tok-at");
    expect(at).toMatchObject({ escopo: "FILAS", jornada: null, campanhas: [], nichos: [] });
    expect(nomes(at.contas)).toEqual(["Conta Empresa Exemplo"]);
    expect(at.etapas.length).toBeGreaterThan(0);
    expect(new Set(at.etapas.map((e) => e.funilId))).toEqual(new Set([FUNIL_PADRAO_ID]));

    const alheio = await pedir("tok-alheio");
    expect(alheio).toMatchObject({ escopo: "FILAS", contas: [], campanhas: [], nichos: [], etapas: [] });

    const gpr = await pedir("tok-gp");
    expect(gpr.escopo).toBe("CONTAS");
    // A segunda conta da carteira não tem nome no catálogo de teste: só entra o que o catálogo devolve.
    expect(nomes(gpr.contas)).toEqual(["Conta Empresa Exemplo"]);
    expect(gpr.campanhas).toEqual([]);

    const ga = await pedir("tok-ga");
    expect(ga).toMatchObject({ escopo: "JORNADA", jornada: "AFILIADO" });
    expect(nomes(ga.contas)).toEqual(["Conta Afiliado Exemplo"]);
    expect(nomes(ga.campanhas)).toEqual(["Campanha Exemplo"]);

    const ceoR = await pedir("tok-ceo");
    expect(ceoR.escopo).toBe("TUDO");
    expect(nomes(ceoR.contas)).toEqual(["Conta Afiliado Exemplo", "Conta Empresa Exemplo"]);

    expect((await request(app).get(`${BASE}/rotulos-da-fila`).set(auth("tok-gp-sem"))).status).toBe(403);
    expect((await request(app).get(`${BASE}/rotulos-da-fila?x=1`).set(auth("tok-at"))).status).toBe(400);
  });

  it("funil_do_lead_para_quem_ve_o_lead", async () => {
    const amb = await ambiente();
    const { app, leadId } = amb;
    const padrao = (await amb.atendimento.funisRepo.buscarFunil(FUNIL_PADRAO_ID))!;
    for (const token of ["tok-at", "tok-ceo"]) {
      const r = await request(app).get(`${BASE}/leads/${leadId}/funil`).set(auth(token));
      expect(r.status, token).toBe(200);
      expect(r.headers["cache-control"]).toBe("no-store");
      const corpo = respostaFunil.parse(r.body);
      expect(corpo.id).toBe(FUNIL_PADRAO_ID);
      expect(corpo.etapas.map((e) => e.id)).toEqual(padrao.etapas.map((e) => e.id));
    }
    expect((await request(app).get(`${BASE}/leads/${leadId}/funil?x=1`).set(auth("tok-at"))).status).toBe(400);
    expect((await request(app).get(`${BASE}/leads/${novoId()}/funil`).set(auth("tok-at"))).status).toBe(404);
  });

  it("reabrir_pela_rota_de_etapa_exige_proxima_e_cria_tarefa", async () => {
    const amb = await ambiente();
    const { app, leadId } = amb;
    const funil = (await amb.atendimento.funisRepo.buscarFunil(FUNIL_PADRAO_ID))!;
    const perdido = funil.etapas.find((e) => e.categoriaBase === "PERDIDO")!;
    const aberta = funil.etapas.find((e) => e.categoriaBase !== "PERDIDO" && e.categoriaBase !== "GANHO")!;

    const encerrado = await request(app)
      .post(`${BASE}/leads/${leadId}/etapa`)
      .set(auth("tok-at"))
      .send({ etapaId: perdido.id, motivo: "Sem interesse agora" });
    expect(encerrado.status).toBe(200);
    expect(await amb.atendimento.distribuicaoRepo.tarefaAbertaDoLead(leadId)).toBeNull();

    amb.atendimento.relogio.avancar(60_000);
    const semProxima = await request(app).post(`${BASE}/leads/${leadId}/etapa`).set(auth("tok-at")).send({ etapaId: aberta.id });
    expect(semProxima.status).toBe(400);
    expect(semProxima.body.erro.detalhes).toEqual({ campo: "proxima" });

    const vencimento = new Date(amb.atendimento.relogio.agora().getTime() + 3_600_000).toISOString();
    const reaberto = await request(app)
      .post(`${BASE}/leads/${leadId}/etapa`)
      .set(auth("tok-at"))
      .send({ etapaId: aberta.id, proxima: { descricao: "Retomar contato", vencimento } });
    expect(reaberto.status).toBe(200);
    expect(reaberto.body).toMatchObject({ etapaId: aberta.id, estado: "ABERTO" });
    const tarefa = await amb.atendimento.distribuicaoRepo.tarefaAbertaDoLead(leadId);
    expect(tarefa).toMatchObject({ estado: "ABERTA", descricao: "Retomar contato" });
    expect(tarefa?.vencimento.toISOString()).toBe(vencimento);
  });

  it("consultas_e_corpos_estritos", async () => {
    const { app, leadId, tarefaId } = await ambiente();
    for (const url of [
      `${BASE}/leads?morno=1`,
      `${BASE}/leads?prazoEstourado=true&prazoEstourado=false`,
      `${BASE}/leads?nome=Pessoa`,
      `${BASE}/leads?limite=500`,
      `${BASE}/leads?contaId=nao-uuid`,
      `${BASE}/leads/nao-uuid`,
      `${BASE}/leads/${leadId}?x=1`,
    ]) {
      expect((await request(app).get(url).set(auth("tok-ceo"))).status, url).toBe(400);
    }
    const vencimento = new Date(Date.now() + 3_600_000).toISOString();
    for (const corpo of [
      { proxima: { descricao: "x", vencimento }, encerramento: { etapaId: novoId() } },
      { proxima: { descricao: "x", vencimento: "amanhã" } },
      { proxima: { descricao: "x", vencimento, extra: 1 } },
      { z: 1 },
    ]) {
      expect((await request(app).post(`${BASE}/tarefas/${tarefaId}/concluir`).set(auth("tok-ceo")).send(corpo)).status).toBe(400);
    }
    expect((await request(app).post(`${BASE}/leads/${leadId}/notas`).set(auth("tok-ceo")).send({ texto: "" })).status).toBe(400);
    expect((await request(app).post(`${BASE}/leads/${leadId}/notas`).set(auth("tok-ceo")).send({ texto: "x".repeat(2001) })).status).toBe(400);
  });
});
