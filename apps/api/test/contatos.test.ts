import { novoId, ok, type Id } from "@mosaico-crm/kernel";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { respostaContatos } from "@mosaico-crm/contracts";
import { EntradaDeLeads, type DetalhesDoLead } from "../src/modules/atendimento/index.js";
import { criarAmbienteHttp } from "./http/ajudantes-http.js";
import { REQUEST_ID, SEG_A_SEX_8_18 } from "./atendimento/mundo.js";

/** Contatos (plano 004, Tarefa G): busca no corpo do POST, escopo da fila e jornadas separadas. */
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const ROTA = "/api/crm/v1/atendimento/contatos/busca";

/** EXEMPLO FICTÍCIO: nomes, contatos e texto de busca de teste (nunca podem aparecer no log). */
const NOME_EMPRESA = "Maria Contatos Exemplo";
const NOME_AFILIADO = "Afiliado Contatos Exemplo";
const NOME_COMPRADOR = "Comprador Contatos Exemplo";
const TELEFONE = "21988887777";
const EMAIL = "maria.contatos@exemplo.test";
const BUSCA_SECRETA = "Maria Contatos";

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

  // Fila EMPRESA com o atendente (ele vê os leads dela); fila AFILIADO e COMPRADOR sem atendente.
  const filaEmpresa = await m.filaPronta(ceo, { jornada: "EMPRESA", membros: [at] });
  const filaAfiliado = await m.filaPronta(ceo, { jornada: "AFILIADO", membros: [] });
  const filaComprador = await m.filaPronta(ceo, { jornada: "COMPRADOR_PARCEIRO", membros: [] });
  const contaEmpresa = filaEmpresa.contas[0]!;
  const contaAfiliado = filaAfiliado.contas[0]!;
  const contaComprador = filaComprador.contas[0]!;
  const ofertaId = novoId();
  m.nomesCatalogo.contas.set(contaEmpresa, "Conta Empresa Exemplo");
  m.nomesCatalogo.contas.set(contaAfiliado, "Conta Afiliado Exemplo");
  m.nomesCatalogo.contas.set(contaComprador, "Conta Comprador Exemplo");
  m.nomesCatalogo.ofertas.set(ofertaId, "Oferta Exemplo");

  const registrar = async (
    filaId: Id,
    contaId: Id,
    detalhes: DetalhesDoLead,
    contato: { telefone: string | null; email: string | null },
  ): Promise<Id> => {
    const r = await m.uow.executar((tx) =>
      new EntradaDeLeads(m.deps).registrar(
        tx,
        { contaId, ofertaId, campanhaId: null, nichoId: null, filaId, contato, detalhes, referenciaId: novoId() },
        m.relogio.agora(),
        { requestId: REQUEST_ID },
      ),
    );
    if (!r.ok) throw new Error(r.erro.mensagem);
    return r.valor.leadId as Id;
  };

  const leadEmpresa = await registrar(
    filaEmpresa.filaId,
    contaEmpresa,
    { jornada: "EMPRESA", nome: NOME_EMPRESA, empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de teste" },
    { telefone: TELEFONE, email: EMAIL },
  );
  m.relogio.avancar(1000);
  const leadAfiliado = await registrar(
    filaAfiliado.filaId,
    contaAfiliado,
    {
      jornada: "AFILIADO",
      nome: NOME_AFILIADO,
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
    { telefone: "21977776666", email: "afiliado.contatos@exemplo.test" },
  );
  m.relogio.avancar(1000);
  const leadComprador = await registrar(
    filaComprador.filaId,
    contaComprador,
    { jornada: "COMPRADOR_PARCEIRO", nome: NOME_COMPRADOR, respostas: null },
    { telefone: "21966665555", email: null },
  );

  // Gestor de parceiro com a conta do comprador na carteira; gestor de afiliados; gestor sem carteira.
  const gp = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaComprador] });
  amb.mundo.identidade.aceitarToken("tok-gp", { idExterno: gp.idExterno!, emailVerificado: null });
  await amb.entrar("GESTOR_AFILIADOS", "tok-ga");
  const semConta = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO" });
  amb.mundo.identidade.aceitarToken("tok-gp-sem", { idExterno: semConta.idExterno!, emailVerificado: null });

  return { ...amb, at, leadEmpresa, leadAfiliado, leadComprador, registrar, contaAfiliado, filaAfiliadoId: filaAfiliado.filaId };
}

type App = Awaited<ReturnType<typeof criarAmbienteHttp>>["app"];
const pedir = (app: App, token: string, corpo: object) => request(app).post(ROTA).set(auth(token)).send(corpo);

type Atendimento = Awaited<ReturnType<typeof ambiente>>["atendimento"];

/** Troca o responsável do lead (sem mexer na fila): o lead continua na fila do atendente. */
async function reatribuir(m: Atendimento, leadId: string, responsavelId: string): Promise<void> {
  const lead = m.funisRepo.todosOsLeads().find((l) => l.id === leadId);
  if (!lead) throw new Error("lead de teste não encontrado");
  await m.uow.executar(async (tx) => {
    await m.funisRepo.salvarLead(tx, { ...lead, responsavelId: responsavelId as Id });
    return ok(null);
  });
}

describe("atendimento.contatos.http (plano 004, Tarefa G)", () => {
  it("busca_respeita_o_escopo_do_perfil", async () => {
    const { app, leadEmpresa, leadAfiliado, leadComprador } = await ambiente();

    const ceo = await pedir(app, "tok-ceo", { jornada: "EMPRESA", pagina: 1 });
    expect(ceo.status).toBe(200);
    expect(ceo.headers["cache-control"]).toBe("no-store");
    expect(respostaContatos.parse(ceo.body).itens.map((i) => i.leadId)).toEqual([leadEmpresa]);

    // Atendente: vê o lead da fila dele; a jornada AFILIADO (sem fila dele) é recusada, sem revelar nada.
    const at = await pedir(app, "tok-at", { jornada: "EMPRESA", pagina: 1 });
    expect(at.status).toBe(200);
    expect(at.body.total).toBe(1);
    const afiliadoParaAtendente = await pedir(app, "tok-at", { jornada: "AFILIADO", pagina: 1 });
    expect(afiliadoParaAtendente.status).toBe(403);

    // Alheio (sem fila nenhuma): nenhuma jornada alcançada, recusada como o gestor sem carteira (403, sem dado).
    const alheio = await pedir(app, "tok-alheio", { jornada: "EMPRESA", pagina: 1 });
    expect(alheio.status).toBe(403);
    expect(alheio.body.erro.codigo).toBe("SEM_PERMISSAO");

    // Gestor de parceiro: só o comprador das contas da carteira.
    const gp = await pedir(app, "tok-gp", { jornada: "COMPRADOR_PARCEIRO", pagina: 1 });
    expect(respostaContatos.parse(gp.body).itens.map((i) => i.leadId)).toEqual([leadComprador]);

    // Gestor de afiliados: só AFILIADO.
    const ga = await pedir(app, "tok-ga", { jornada: "AFILIADO", pagina: 1 });
    expect(respostaContatos.parse(ga.body).itens.map((i) => i.leadId)).toEqual([leadAfiliado]);
  });

  it("frente_inclui_quero_indicar_so_com_o_flag", async () => {
    // Empresas (Tarefa H, aba Afiliados): "frente ou Quero indicar". Sem o flag, a busca segue só a frente.
    const { app, leadAfiliado, registrar, contaAfiliado, filaAfiliadoId } = await ambiente();
    // EXEMPLO FICTÍCIO: afiliado que só clicou em "Quero indicar" de avenos (frente confirmada: sem-preferencia).
    const indicador = await registrar(
      filaAfiliadoId,
      contaAfiliado,
      {
        jornada: "AFILIADO",
        nome: "Indicador Exemplo",
        cidade: "Cidade Exemplo",
        uf: "RJ",
        vendas: "atual",
        segmentos: [],
        frente: "sem-preferencia",
        pagamento: "mei",
        comoConheceu: "indicacao",
        indicacao: null,
        interesse: { produto: "avenos", origem: "seu-produto", em: new Date("2026-12-01T12:00:00.000Z") },
      },
      { telefone: "21955554444", email: "indicador.contatos@exemplo.test" },
    );
    const ids = (corpo: object) => pedir(app, "tok-ga", corpo).then((r) => respostaContatos.parse(r.body).itens.map((i) => i.leadId));
    expect(await ids({ jornada: "AFILIADO", frente: "avenos", incluirQueroIndicar: true, pagina: 1 })).toEqual([indicador]);
    expect(await ids({ jornada: "AFILIADO", frente: "avenos", pagina: 1 })).toEqual([]);
    expect(await ids({ jornada: "AFILIADO", frente: "radio", incluirQueroIndicar: true, pagina: 1 })).toEqual([leadAfiliado]);
  });

  it("jornadas_nao_se_misturam_na_resposta", async () => {
    const { app, leadEmpresa, leadAfiliado, leadComprador } = await ambiente();

    // Mesmo texto de busca nas três jornadas: cada resposta traz só a própria jornada.
    const porJornada = async (jornada: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO") => {
      const r = await pedir(app, "tok-ceo", { jornada, busca: "Contatos", pagina: 1 });
      expect(r.status).toBe(200);
      return respostaContatos.parse(r.body).itens.map((i) => i.leadId);
    };
    expect(await porJornada("EMPRESA")).toEqual([leadEmpresa]);
    expect(await porJornada("AFILIADO")).toEqual([leadAfiliado]);
    expect(await porJornada("COMPRADOR_PARCEIRO")).toEqual([leadComprador]);

    // Rótulo secundário e conta de cada jornada, sem telefone nem e-mail na lista.
    const ceo = await pedir(app, "tok-ceo", { jornada: "AFILIADO", pagina: 1 });
    const item = respostaContatos.parse(ceo.body).itens[0]!;
    expect(item).toMatchObject({ rotuloSecundario: "Cidade Exemplo/RJ", conta: "Conta Afiliado Exemplo" });
    expect(Object.keys(item)).not.toEqual(expect.arrayContaining(["telefone", "email"]));
    expect(JSON.stringify(ceo.body)).not.toContain("21977776666");
    expect(JSON.stringify(ceo.body)).not.toContain("afiliado.contatos@exemplo.test");

    const empresa = await pedir(app, "tok-ceo", { jornada: "EMPRESA", pagina: 1 });
    expect(respostaContatos.parse(empresa.body).itens[0]).toMatchObject({
      rotuloSecundario: "Empresa Exemplo",
      oferta: "Oferta Exemplo",
      etapa: { categoriaBase: "NOVO" },
    });
  });

  it("busca_nao_aparece_no_log", async () => {
    const { app, linhasDeLog } = await ambiente();

    const achou = await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: BUSCA_SECRETA, pagina: 1 });
    expect(achou.status).toBe(200);
    expect(achou.body.total).toBe(1);
    // Texto de busca que não casa, e busca só com telefone (dígitos).
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: "Nao Existe Exemplo", pagina: 1 })).body.total).toBe(0);
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: TELEFONE, pagina: 1 })).body.total).toBe(1);
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: "maria.contatos", pagina: 1 })).body.total).toBe(1);

    // Log: só o modelo da rota; nada do texto buscado, nem telefone, e-mail ou nome.
    const log = linhasDeLog.join("\n");
    expect(log).toContain(ROTA);
    for (const proibido of [BUSCA_SECRETA, "Nao Existe Exemplo", TELEFONE, EMAIL, NOME_EMPRESA, "maria.contatos"]) {
      expect(log).not.toContain(proibido);
    }
  });

  it("busca_curta_ou_longa_e_recusada", async () => {
    const { app } = await ambiente();
    const recusadas: [string, string][] = [
      ["a", "busca"],
      ["   ", "busca"],
      ["x".repeat(81), "busca"],
    ];
    for (const [busca, campo] of recusadas) {
      const r = await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca, pagina: 1 });
      expect(r.status, `busca de ${busca.length} caracteres`).toBe(400);
      expect(r.body.erro.codigo).toBe("VALIDACAO");
      expect(r.body.erro.detalhes).toEqual({ campo });
      // O erro não devolve o texto recusado.
      expect(JSON.stringify(r.body)).not.toContain("xxxxxxxxxx");
    }
    // Limites aceitos: 2 e 80 caracteres.
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: "Ma", pagina: 1 })).status).toBe(200);
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", busca: "x".repeat(80), pagina: 1 })).status).toBe(200);
    // Busca na URL não existe: o corpo é o único lugar.
    expect((await request(app).post(`${ROTA}?busca=Maria`).set(auth("tok-ceo")).send({ jornada: "EMPRESA", pagina: 1 })).status).toBe(200);
    expect((await pedir(app, "tok-ceo", { jornada: "EMPRESA", pagina: 0 })).body.erro.detalhes).toEqual({ campo: "pagina" });
  });

  it("gestor_parceiro_nao_consulta_jornada_afiliado", async () => {
    const { app } = await ambiente();
    // Gestor de parceiro: AFILIADO e EMPRESA são recusados (403), mesmo com a conta dele na carteira.
    for (const jornada of ["AFILIADO", "EMPRESA"] as const) {
      const r = await pedir(app, "tok-gp", { jornada, pagina: 1 });
      expect(r.status, jornada).toBe(403);
      expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
    }
    // Gestor de afiliados não vê as outras jornadas.
    expect((await pedir(app, "tok-ga", { jornada: "EMPRESA", pagina: 1 })).status).toBe(403);
    // Sem carteira: recusado em qualquer jornada.
    expect((await pedir(app, "tok-gp-sem", { jornada: "COMPRADOR_PARCEIRO", pagina: 1 })).status).toBe(403);
    // Sem token: 401.
    expect((await request(app).post(ROTA).send({ jornada: "EMPRESA", pagina: 1 })).status).toBe(401);
  });

  it("atendente_nao_ve_nome_do_colega_em_contatos", async () => {
    const { app, atendimento, mundo, at, leadEmpresa } = await ambiente();
    const colega = await mundo.semear({ perfil: "ATENDENTE", nome: "Colega Contatos Exemplo" });
    await reatribuir(atendimento, leadEmpresa, colega.id);

    // Mesma regra da fila: quem não gerencia usuários vê "Outra pessoa", nunca o nome do colega.
    const pelo = await pedir(app, "tok-at", { jornada: "EMPRESA", pagina: 1 });
    expect(pelo.status).toBe(200);
    expect(respostaContatos.parse(pelo.body).itens[0]?.responsavel).toBe("Outra pessoa");
    expect(JSON.stringify(pelo.body)).not.toContain("Colega Contatos Exemplo");

    // Lead do próprio atendente: "Você".
    await reatribuir(atendimento, leadEmpresa, at.id);
    const proprio = await pedir(app, "tok-at", { jornada: "EMPRESA", pagina: 1 });
    expect(respostaContatos.parse(proprio.body).itens[0]?.responsavel).toBe("Você");

    // CEO (gerencia usuários) vê o nome do responsável.
    await reatribuir(atendimento, leadEmpresa, colega.id);
    const ceo = await pedir(app, "tok-ceo", { jornada: "EMPRESA", pagina: 1 });
    expect(respostaContatos.parse(ceo.body).itens[0]?.responsavel).toBe("Colega Contatos Exemplo");
  });

  it("busca_nao_cruza_escopo_da_fila", async () => {
    const { app } = await ambiente();
    // Atendente busca o nome de leads fora da fila dele: total 0 (jornada sem fila dele: 403, sem revelar nada).
    expect((await pedir(app, "tok-at", { jornada: "EMPRESA", busca: NOME_AFILIADO, pagina: 1 })).body.total).toBe(0);
    expect((await pedir(app, "tok-at", { jornada: "AFILIADO", busca: NOME_AFILIADO, pagina: 1 })).status).toBe(403);
    expect((await pedir(app, "tok-at", { jornada: "COMPRADOR_PARCEIRO", busca: NOME_COMPRADOR, pagina: 1 })).status).toBe(403);
    // Controle: o lead da fila dele aparece.
    expect((await pedir(app, "tok-at", { jornada: "EMPRESA", busca: NOME_EMPRESA, pagina: 1 })).body.total).toBe(1);
    // Gestor de parceiro busca o comprador da carteira dele, e nada de outra conta.
    expect((await pedir(app, "tok-gp", { jornada: "COMPRADOR_PARCEIRO", busca: NOME_COMPRADOR, pagina: 1 })).body.total).toBe(1);
    expect((await pedir(app, "tok-gp", { jornada: "COMPRADOR_PARCEIRO", busca: NOME_EMPRESA, pagina: 1 })).body.total).toBe(0);
  });

  it("rotulos_da_fila_devolvem_as_jornadas_que_o_perfil_ve", async () => {
    const { app } = await ambiente();
    const rotulos = (token: string) => request(app).get("/api/crm/v1/atendimento/rotulos-da-fila").set(auth(token));
    // Atendente: só a jornada das filas em que está; as abas da tela saem daqui.
    expect((await rotulos("tok-at")).body.jornadas).toEqual(["EMPRESA"]);
    expect((await rotulos("tok-ceo")).body.jornadas).toEqual(["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"]);
    expect((await rotulos("tok-gp")).body.jornadas).toEqual(["COMPRADOR_PARCEIRO"]);
    expect((await rotulos("tok-ga")).body.jornadas).toEqual(["AFILIADO"]);
    expect((await rotulos("tok-alheio")).body.jornadas).toEqual([]);
  });
});

/**
 * Tarefa F (plano 005): situação da avaliação e aprovados por empresa. A situação vem da porta
 * `SituacoesDeAvaliacao` (o atendimento não lê o schema `afiliados`). EXEMPLO FICTÍCIO: nomes de teste.
 */
describe("atendimento.contatos.afiliados (plano 005, Tarefa F)", () => {
  const NOME_APROVADO_A = "Aprovado A Exemplo";
  const NOME_APROVADO_B = "Aprovado B Exemplo";
  const NOME_EM_AVALIACAO = "Em Avaliacao Exemplo";

  const dadosAfiliado = (nome: string): DetalhesDoLead => ({
    jornada: "AFILIADO",
    nome,
    cidade: "Cidade Exemplo",
    uf: "RJ",
    vendas: "atual",
    segmentos: [],
    frente: "radio",
    pagamento: "mei",
    comoConheceu: "indicacao",
    indicacao: null,
    interesse: null,
  });

  /** Ambiente + três afiliados: A aprovado para a conta A, B aprovado para a conta B, um em avaliação. */
  async function comAvaliacoes() {
    const amb = await ambiente();
    const { afiliados, registrar, contaAfiliado, filaAfiliadoId } = amb;
    const gestor = await afiliados.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
    const admin = await afiliados.m.acesso.semear({ perfil: "CEO" });
    const novo = (nome: string, telefone: string) =>
      registrar(filaAfiliadoId, contaAfiliado, dadosAfiliado(nome), { telefone, email: null });
    const leadA = await novo(NOME_APROVADO_A, "21933332222");
    const leadB = await novo(NOME_APROVADO_B, "21922221111");
    const leadEm = await novo(NOME_EM_AVALIACAO, "21911110000");
    const parceiraA = afiliados.contas.adicionarParceira();
    const parceiraB = afiliados.contas.adicionarParceira();
    for (const lead of [leadA, leadB, leadEm]) {
      const r = await afiliados.avaliacao.abrir(gestor, lead, REQUEST_ID);
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    for (const [lead, conta] of [
      [leadA, parceiraA],
      [leadB, parceiraB],
    ] as const) {
      const r = await afiliados.decisoes.decidir(lead, "APROVAR", [conta], null, gestor, REQUEST_ID);
      if (!r.ok) throw new Error(r.erro.mensagem);
    }
    return { ...amb, gestor, admin, leadA, leadB, leadEm, parceiraA, parceiraB };
  }

  /** Ids da lista (ordenados) para a consulta; falha se a resposta não for 200. */
  async function idsDe(app: App, token: string, corpo: object): Promise<string[]> {
    const r = await pedir(app, token, corpo);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return respostaContatos.parse(r.body).itens.map((i) => i.leadId).sort();
  }

  it("filtro_situacao_so_na_jornada_afiliado", async () => {
    const { app } = await ambiente();
    const naEmpresa = await pedir(app, "tok-ceo", { jornada: "EMPRESA", situacaoAvaliacao: "LIBERADO", pagina: 1 });
    expect(naEmpresa.status).toBe(400);
    expect(naEmpresa.body.erro.codigo).toBe("VALIDACAO");
    expect(naEmpresa.body.erro.detalhes).toEqual({ campo: "situacaoAvaliacao" });

    const noComprador = await pedir(app, "tok-ceo", { jornada: "COMPRADOR_PARCEIRO", contaDirecionadaId: novoId(), pagina: 1 });
    expect(noComprador.status).toBe(400);
    expect(noComprador.body.erro.codigo).toBe("VALIDACAO");
    expect(noComprador.body.erro.detalhes).toEqual({ campo: "contaDirecionadaId" });

    // Na jornada AFILIADO o mesmo filtro passa (sem avaliação nenhuma, nada aparece como liberado).
    const naAfiliado = await pedir(app, "tok-ceo", { jornada: "AFILIADO", situacaoAvaliacao: "LIBERADO", pagina: 1 });
    expect(naAfiliado.status).toBe(200);
    expect(naAfiliado.body.total).toBe(0);
  });

  it("situacao_na_lista_e_sem_avaliacao_em_afiliado_e_nula_nas_outras", async () => {
    const { app, leadAfiliado, leadEmpresa } = await ambiente();
    const afiliados = respostaContatos.parse((await pedir(app, "tok-ga", { jornada: "AFILIADO", pagina: 1 })).body);
    expect(afiliados.itens[0]).toMatchObject({ leadId: leadAfiliado, situacaoAvaliacao: "SEM_AVALIACAO" });

    const empresa = respostaContatos.parse((await pedir(app, "tok-ceo", { jornada: "EMPRESA", pagina: 1 })).body);
    expect(empresa.itens[0]).toMatchObject({ leadId: leadEmpresa, situacaoAvaliacao: null });
  });

  it("filtro_situacao_sem_avaliacao_exclui_quem_ja_tem_avaliacao", async () => {
    const { app, leadAfiliado } = await comAvaliacoes();
    expect(await idsDe(app, "tok-ga", { jornada: "AFILIADO", situacaoAvaliacao: "SEM_AVALIACAO", pagina: 1 })).toEqual([leadAfiliado]);
  });

  it("aprovados_por_empresa_so_os_direcionados_a_conta", async () => {
    const { app, afiliados, admin, gestor, leadA, leadB, leadEm, parceiraA, parceiraB } = await comAvaliacoes();
    const aprovadosDe = (conta: string) => idsDe(app, "tok-ga", { jornada: "AFILIADO", contaDirecionadaId: conta, pagina: 1 });
    const porSituacao = (situacaoAvaliacao: string) => idsDe(app, "tok-ga", { jornada: "AFILIADO", situacaoAvaliacao, pagina: 1 });

    // Aguardando liberação: cada conta vê só o próprio direcionado.
    expect(await aprovadosDe(parceiraA)).toEqual([leadA]);
    expect(await aprovadosDe(parceiraB)).toEqual([leadB]);
    expect(await porSituacao("APROVADO_AGUARDANDO_LIBERACAO")).toEqual([leadA, leadB].sort());
    expect(await porSituacao("EM_AVALIACAO")).toEqual([leadEm]);

    // Liberado continua entre os aprovados da conta.
    const liberada = await afiliados.liberacoes.confirmarLiberacao(leadB, admin, null, REQUEST_ID);
    if (!liberada.ok) throw new Error(liberada.erro.mensagem);
    expect(await aprovadosDe(parceiraB)).toEqual([leadB]);
    expect(await porSituacao("LIBERADO")).toEqual([leadB]);

    // Reaberta: sai dos aprovados da conta (vale a decisão vigente, não a antiga).
    const reaberta = await afiliados.reaberturas.reabrir(gestor, leadA, "Motivo de teste", REQUEST_ID);
    if (!reaberta.ok) throw new Error(reaberta.erro.mensagem);
    expect(await aprovadosDe(parceiraA)).toEqual([]);
    expect(await porSituacao("EM_AVALIACAO")).toEqual([leadA, leadEm].sort());
  });

  it("gestor_parceiro_nao_ve_aprovados", async () => {
    const { app, parceiraA } = await comAvaliacoes();
    const corpos = [
      { jornada: "AFILIADO", contaDirecionadaId: parceiraA, pagina: 1 },
      { jornada: "AFILIADO", situacaoAvaliacao: "APROVADO_AGUARDANDO_LIBERACAO", pagina: 1 },
    ];
    for (const token of ["tok-gp", "tok-gp-sem", "tok-at", "tok-alheio"]) {
      for (const corpo of corpos) {
        const r = await pedir(app, token, corpo);
        expect(r.status, token).toBe(403);
        expect(r.body.erro.codigo).toBe("SEM_PERMISSAO");
        expect(JSON.stringify(r.body)).not.toContain(NOME_APROVADO_A);
      }
    }
  });
});
