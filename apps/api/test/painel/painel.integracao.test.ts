import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, RelogioFixo, type Id } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { respostaPainelEquipe, respostaPainelFunil, type RespostaPainelFunil } from "@mosaico-crm/contracts";
import { criarComposicaoPainel } from "../../src/composicao.js";
import { FusoSaoPaulo, PRAZO_ESTOURADO, somarPrazoUtilNaGrade } from "../../src/modules/atendimento/index.js";
import type { AtorPainel } from "../../src/modules/painel/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

// Dados fixos, EXEMPLO FICTÍCIO: nenhum nome, conta ou número real.
let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE atendimento.nota_lead, atendimento.movimento_lead, atendimento.historico_lead, atendimento.possivel_mesmo_contato, atendimento.contato_lead, atendimento.tarefa, atendimento.rodizio_fila, atendimento.lead_afiliado, atendimento.lead_empresa, atendimento.lead_comprador, atendimento.lead, atendimento.etapa, atendimento.funil, atendimento.fila_membro, atendimento.fila_conta, atendimento.fila, atendimento.atendente, catalogo.landing, catalogo.chave_formulario, catalogo.nicho, catalogo.campanha, catalogo.oferta, catalogo.conta, acesso.usuario_conta, acesso.usuario, infra.outbox_evento CASCADE`;
}

const NOV = { inicio: "2026-11-01", fim: "2026-11-30" };
/** Segunda 07/12/2026 10h em São Paulo: depois de todo o período. */
const AGORA = new Date("2026-12-07T13:00:00.000Z");
const SEG_A_SEX_8_18 = [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: 480, fim: 1080 }));

const ids = {
  contaA: novoId(),
  contaB: novoId(),
  contaC: novoId(),
  funilP: novoId(),
  funilA: novoId(),
  pNovo: novoId(),
  pAnd: novoId(),
  pGanho: novoId(),
  pPerd: novoId(),
  aEntrada: novoId(),
  aFechado: novoId(),
  fila: novoId(),
  atendente: novoId(),
};

async function semearBase(): Promise<void> {
  const t = new Date("2026-10-01T12:00:00.000Z");
  for (const [id, nome] of [
    [ids.contaA, "Conta A EXEMPLO FICTÍCIO"],
    [ids.contaB, "Conta B EXEMPLO FICTÍCIO"],
    [ids.contaC, "Conta C EXEMPLO FICTÍCIO"],
  ] as const) {
    await prisma.$executeRaw`INSERT INTO catalogo.conta (id, tipo, nome, "criadoEm", "atualizadoEm") VALUES (${id}::uuid, 'PARCEIRO', ${nome}, ${t}, ${t})`;
  }
  await prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "criadoEm", "atualizadoEm") VALUES (${ids.funilP}::uuid, 'Padrão', 'PADRAO', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO atendimento.funil (id, nome, escopo, "contaId", "criadoEm", "atualizadoEm") VALUES (${ids.funilA}::uuid, 'Funil da conta A', 'CONTA', ${ids.contaA}::uuid, ${t}, ${t})`;
  const etapas: Array<[Id, Id, string, string, number]> = [
    [ids.pNovo, ids.funilP, "Novo", "NOVO", 0],
    [ids.pAnd, ids.funilP, "Em contato", "EM_ANDAMENTO", 1],
    [ids.pGanho, ids.funilP, "Ganho", "GANHO", 2],
    [ids.pPerd, ids.funilP, "Perdido", "PERDIDO", 3],
    // Funil próprio com nomes diferentes: só a categoria base importa.
    [ids.aEntrada, ids.funilA, "Entrada", "NOVO", 0],
    [ids.aFechado, ids.funilA, "Contrato assinado", "GANHO", 1],
  ];
  for (const [id, funilId, nome, categoria, ordem] of etapas) {
    await prisma.$executeRaw`INSERT INTO atendimento.etapa (id, "funilId", nome, "categoriaBase", ordem, "criadoEm", "atualizadoEm")
      VALUES (${id}::uuid, ${funilId}::uuid, ${nome}, ${categoria}::"atendimento"."CategoriaBaseEtapa", ${ordem}, ${t}, ${t})`;
  }
  await prisma.$executeRaw`INSERT INTO atendimento.fila (id, nome, jornada, horario, "prazoPrimeiroContatoMin", estado, "criadoEm", "atualizadoEm")
    VALUES (${ids.fila}::uuid, 'Fila EXEMPLO FICTÍCIO', 'EMPRESA', ${JSON.stringify(SEG_A_SEX_8_18)}::jsonb, 30, 'INATIVA', ${t}, ${t})`;
  await prisma.$executeRaw`INSERT INTO acesso.usuario (id, email, nome, perfil, estado, "criadoEm", "atualizadoEm")
    VALUES (${ids.atendente}::uuid, 'atendente@exemplo.test', 'Atendente Exemplo', 'ATENDENTE', 'ATIVO', ${t}, ${t})`;
}

interface DadosLead {
  jornada: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO";
  contaId: Id;
  funilId: Id;
  etapaId: Id;
  criadoEm: Date;
  filaId?: Id | null;
  responsavelId?: Id | null;
}

async function lead(d: DadosLead): Promise<Id> {
  const id = novoId();
  await prisma.$executeRaw`INSERT INTO atendimento.lead (id, jornada, "contaId", "ofertaId", "funilId", "etapaId", "responsavelId", "filaId", "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, ${d.jornada}::"atendimento"."JornadaAtendimento", ${d.contaId}::uuid, ${novoId()}::uuid, ${d.funilId}::uuid, ${d.etapaId}::uuid,
            ${d.responsavelId ?? null}::uuid, ${d.filaId ?? null}::uuid, ${d.criadoEm}, ${d.criadoEm})`;
  return id;
}

async function tarefa(leadId: Id, estado: "ABERTA" | "CONCLUIDA" | "CANCELADA", vencimento: Date, encerradaEm: Date | null, prazoEstouradoEm: Date | null = null): Promise<Id> {
  const id = novoId();
  await prisma.$executeRaw`INSERT INTO atendimento.tarefa (id, "leadId", tipo, descricao, vencimento, estado, "prazoEstouradoEm", "encerradaEm", "criadoEm", "atualizadoEm")
    VALUES (${id}::uuid, ${leadId}::uuid, 'PROXIMA_ACAO', 'Fazer o primeiro contato', ${vencimento}, ${estado}::"atendimento"."EstadoTarefa", ${prazoEstouradoEm}, ${encerradaEm}, ${vencimento}, ${vencimento})`;
  return id;
}

const novembro = (dia: number, horaUtc = 15) => new Date(Date.UTC(2026, 10, dia, horaUtc));

/** Conversão e jornadas: dois funis diferentes, três contas, as três jornadas. */
async function semearFunil(): Promise<void> {
  // COMPRADOR_PARCEIRO, conta A, funil próprio: 1 ganho ("Contrato assinado") e 1 novo ("Entrada").
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaA, funilId: ids.funilA, etapaId: ids.aFechado, criadoEm: novembro(3) });
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaA, funilId: ids.funilA, etapaId: ids.aEntrada, criadoEm: novembro(4) });
  // COMPRADOR_PARCEIRO, conta B, funil padrão: 1 ganho ("Ganho") e 1 perdido.
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pGanho, criadoEm: novembro(5) });
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pPerd, criadoEm: novembro(6) });
  // Período anterior (outubro): 1 ganho da conta B.
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pGanho, criadoEm: new Date("2026-10-20T15:00:00.000Z") });
  // Fora dos dois períodos (setembro): não conta.
  await lead({ jornada: "COMPRADOR_PARCEIRO", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pGanho, criadoEm: new Date("2026-09-20T15:00:00.000Z") });
  // AFILIADO, conta C: 2 em andamento e 1 ganho.
  for (const etapaId of [ids.pAnd, ids.pAnd, ids.pGanho]) {
    await lead({ jornada: "AFILIADO", contaId: ids.contaC, funilId: ids.funilP, etapaId, criadoEm: novembro(10) });
  }
}

const ceo: AtorPainel = { id: novoId(), perfil: "CEO", estado: "ATIVO", contasNaCarteira: [], podeVerPainel: true };

function painel() {
  return criarComposicaoPainel(prisma, { relogio: new RelogioFixo(AGORA) }).casosDeUso.painel;
}

function linhaDe(r: RespostaPainelFunil, jornada: string) {
  const linha = r.linhas.find((l) => l.jornada === jornada);
  if (!linha) throw new Error(`sem linha ${jornada}`);
  return linha;
}

/** Caminha a resposta e devolve os caminhos de todo campo que pareça um total sem rótulo. */
function camposDeTotal(valor: unknown, caminho = "$"): string[] {
  if (Array.isArray(valor)) return valor.flatMap((v, i) => camposDeTotal(v, `${caminho}[${i}]`));
  if (typeof valor !== "object" || valor === null) return [];
  return Object.entries(valor).flatMap(([k, v]) => [
    ...(/total|soma|geral/i.test(k) ? [`${caminho}.${k}`] : []),
    ...camposDeTotal(v, `${caminho}.${k}`),
  ]);
}

/** Todo objeto com número de métrica está dentro de uma linha rotulada pela jornada. */
function metricasSemJornada(valor: unknown, jornadaAcima: boolean, caminho = "$"): string[] {
  if (Array.isArray(valor)) return valor.flatMap((v, i) => metricasSemJornada(v, jornadaAcima, `${caminho}[${i}]`));
  if (typeof valor !== "object" || valor === null) return [];
  const temJornada = jornadaAcima || "jornada" in valor;
  return Object.entries(valor).flatMap(([k, v]) =>
    typeof v === "number" && !temJornada ? [`${caminho}.${k}`] : metricasSemJornada(v, temJornada, `${caminho}.${k}`),
  );
}

describe("painel.integracao (PostgreSQL)", () => {
  beforeEach(async () => {
    await limpar();
    await semearBase();
  });

  it("conversao_usa_categoria_base", async () => {
    await semearFunil();
    const r = await painel().funil(ceo, { ...NOV, agrupamento: "jornada" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    const comprador = linhaDe(r.valor, "COMPRADOR_PARCEIRO");
    // "Contrato assinado" (funil da conta A) e "Ganho" (funil padrão) somam como GANHO.
    expect(comprador.atual).toEqual({ entradas: 4, novos: 1, emAndamento: 0, ganhos: 2, perdidos: 1, conversao: 0.5 });
    expect(comprador.anterior).toEqual({ entradas: 1, novos: 0, emAndamento: 0, ganhos: 1, perdidos: 0, conversao: 1 });
    expect(r.valor.anterior).toEqual({ inicio: "2026-10-02", fim: "2026-10-31" });

    // Por conta: cada funil continua somando pela categoria.
    const porConta = await painel().funil(ceo, { ...NOV, agrupamento: "conta" });
    if (!porConta.ok) throw new Error(porConta.erro.mensagem);
    const contaA = porConta.valor.linhas.find((l) => l.chave?.id === ids.contaA)!;
    expect(contaA.jornada).toBe("COMPRADOR_PARCEIRO");
    expect(contaA.chave?.nome).toBe("Conta A EXEMPLO FICTÍCIO");
    expect(contaA.atual).toMatchObject({ entradas: 2, ganhos: 1, conversao: 0.5 });
    respostaPainelFunil.parse(porConta.valor);
  });

  it("jornadas_nunca_somadas_num_mesmo_total_sem_rotulo", async () => {
    await semearFunil();
    const r = await painel().funil(ceo, { ...NOV, agrupamento: "jornada" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    respostaPainelFunil.parse(r.valor);
    // Uma linha por jornada, sempre as três (com zeros), cada uma com o seu número.
    expect(r.valor.linhas.map((l) => l.jornada)).toEqual(["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"]);
    expect(r.valor.linhas.map((l) => l.atual.entradas)).toEqual([3, 0, 4]);
    // Nenhum campo de total e nenhum número fora de uma linha rotulada pela jornada.
    expect(camposDeTotal(r.valor)).toEqual([]);
    expect(metricasSemJornada(r.valor, false)).toEqual([]);

    const equipe = await painel().equipe(ceo, NOV);
    if (!equipe.ok) throw new Error(equipe.erro.mensagem);
    respostaPainelEquipe.parse(equipe.valor);
    expect(camposDeTotal(equipe.valor)).toEqual([]);
    expect(metricasSemJornada(equipe.valor, false)).toEqual([]);
    expect(equipe.valor.porJornada.map((l) => l.jornada)).toEqual(["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"]);
  });

  it("tempo_primeiro_contato_em_horario_util", async () => {
    // Sexta 27/11/2026 17h em São Paulo; primeiro contato na segunda 30/11 às 9h.
    const entrou = new Date("2026-11-27T20:00:00.000Z");
    const contato = new Date("2026-11-30T12:00:00.000Z");
    const medido = await lead({ jornada: "EMPRESA", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pAnd, criadoEm: entrou, filaId: ids.fila, responsavelId: ids.atendente });
    // A tarefa inicial foi cancelada (redistribuição automática); conta a primeira CONCLUÍDA.
    await tarefa(medido, "CANCELADA", entrou, new Date("2026-11-27T20:30:00.000Z"));
    await tarefa(medido, "CONCLUIDA", entrou, contato);
    await tarefa(medido, "ABERTA", new Date("2026-12-10T13:00:00.000Z"), null);
    // Sem fila (sem horário): não entra na mediana.
    const semHorario = await lead({ jornada: "EMPRESA", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pAnd, criadoEm: entrou });
    await tarefa(semHorario, "CONCLUIDA", entrou, contato);
    // Ainda sem contato.
    await lead({ jornada: "EMPRESA", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pNovo, criadoEm: entrou, filaId: ids.fila });

    const r = await painel().equipe(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    const empresa = r.valor.porJornada.find((l) => l.jornada === "EMPRESA")!;
    // 1h na sexta (17h–18h) + 1h na segunda (8h–9h) = 120 min úteis (de relógio seriam 64 h).
    expect(empresa.tempoPrimeiroContato).toEqual({ medianaMinutosUteis: 120, medidos: 1, aguardando: 1, semHorario: 1 });
    // Mesma conta do horário útil do atendimento: 120 min úteis a partir da entrada caem no contato.
    expect(somarPrazoUtilNaGrade(SEG_A_SEX_8_18 as never, entrou, 120, new FusoSaoPaulo())).toEqual(contato);
    const doAtendente = r.valor.porAtendente.find((l) => l.responsavelId === ids.atendente)!;
    expect(doAtendente).toMatchObject({ jornada: "EMPRESA", responsavelNome: "Atendente Exemplo", entradas: 1, medianaMinutosUteis: 120, medidos: 1 });
  });

  it("grade_vazia_devolve_null_e_nunca_zero", async () => {
    // A tabela `atendimento.fila` já recusa `[]` (CHECK fila_horario_lista); a função é a defesa
    // do painel caso a grade chegue vazia por outro caminho: sem grade não é "0 minuto".
    const inicio = new Date("2026-11-30T12:00:00.000Z");
    const fim = new Date("2026-11-30T15:00:00.000Z");
    const [vazia] = await prisma.$queryRaw<{ m: unknown }[]>`SELECT painel.minutos_uteis(${inicio}, ${fim}, '[]'::jsonb) AS m`;
    expect(vazia!.m).toBeNull();
    const [nula] = await prisma.$queryRaw<{ m: unknown }[]>`SELECT painel.minutos_uteis(${inicio}, ${fim}, NULL) AS m`;
    expect(nula!.m).toBeNull();
    const [comGrade] = await prisma.$queryRaw<{ m: unknown }[]>`SELECT painel.minutos_uteis(${inicio}, ${fim}, ${JSON.stringify(SEG_A_SEX_8_18)}::jsonb)::float8 AS m`;
    expect(comGrade!.m).toBe(180);
  });

  it("equipe_le_so_leads_do_periodo_ou_abertos", async () => {
    // Lead antigo e encerrado, com tarefa velha aberta e primeiro contato: não entra em nada.
    const antigo = await lead({ jornada: "EMPRESA", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pGanho, criadoEm: new Date("2025-01-10T15:00:00.000Z"), responsavelId: ids.atendente, filaId: ids.fila });
    await tarefa(antigo, "CONCLUIDA", new Date("2025-01-10T15:00:00.000Z"), new Date("2025-01-10T16:00:00.000Z"));
    // Lead antigo e aberto: continua nos números de agora (parado, tarefa atrasada).
    const antigoAberto = await lead({ jornada: "EMPRESA", contaId: ids.contaB, funilId: ids.funilP, etapaId: ids.pAnd, criadoEm: new Date("2025-01-10T15:00:00.000Z"), responsavelId: ids.atendente });
    await tarefa(antigoAberto, "ABERTA", new Date("2025-02-01T15:00:00.000Z"), null);
    const r = await painel().equipe(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.porJornada.find((l) => l.jornada === "EMPRESA")).toMatchObject({
      tempoPrimeiroContato: { medidos: 0, aguardando: 0, semHorario: 0 },
      leadsParados: 1,
      tarefasAtrasadas: 1,
    });
    expect(r.valor.porAtendente).toEqual([
      expect.objectContaining({ jornada: "EMPRESA", responsavelId: ids.atendente, entradas: 0, ganhos: 0, leadsParados: 1, tarefasAtrasadas: 1, medidos: 0 }),
    ]);
  });

  it("tarefas_atrasadas_contam_tarefas_distintas_nunca_eventos", async () => {
    const vencida = new Date("2026-12-01T13:00:00.000Z");
    const parado = await lead({ jornada: "AFILIADO", contaId: ids.contaC, funilId: ids.funilP, etapaId: ids.pAnd, criadoEm: novembro(20), responsavelId: ids.atendente });
    const tarefaId = await tarefa(parado, "ABERTA", vencida, null, vencida);
    // O `PrazoEstourado` saiu duas vezes para a mesma tarefa (verificador + redistribuição manual).
    for (let i = 0; i < 2; i++) {
      await prisma.$executeRaw`INSERT INTO infra.outbox_evento (id, tipo, versao, dados, "ocorridoEm", "proximaTentativaEm")
        VALUES (${novoId()}::uuid, ${PRAZO_ESTOURADO}, 1, ${JSON.stringify({ tarefaId, leadId: parado })}::jsonb, ${vencida}, ${vencida})`;
    }
    // Em dia: não é atrasada nem parada.
    const emDia = await lead({ jornada: "AFILIADO", contaId: ids.contaC, funilId: ids.funilP, etapaId: ids.pAnd, criadoEm: novembro(20) });
    await tarefa(emDia, "ABERTA", new Date("2026-12-09T13:00:00.000Z"), null);
    // Aberto e sem próxima ação: parado, sem tarefa atrasada.
    await lead({ jornada: "AFILIADO", contaId: ids.contaC, funilId: ids.funilP, etapaId: ids.pNovo, criadoEm: novembro(20) });
    // Encerrado (ganho) com tarefa velha aberta: fora das duas contas.
    const ganho = await lead({ jornada: "AFILIADO", contaId: ids.contaC, funilId: ids.funilP, etapaId: ids.pGanho, criadoEm: novembro(20) });
    await tarefa(ganho, "ABERTA", vencida, null, vencida);

    const r = await painel().equipe(ceo, NOV);
    if (!r.ok) throw new Error(r.erro.mensagem);
    const afiliado = r.valor.porJornada.find((l) => l.jornada === "AFILIADO")!;
    expect(afiliado).toMatchObject({ tarefasAtrasadas: 1, leadsParados: 2 });
    expect(r.valor.porAtendente.find((l) => l.responsavelId === ids.atendente)).toMatchObject({ tarefasAtrasadas: 1, leadsParados: 1 });
    expect(r.valor.referencia).toBe(AGORA.toISOString());
  });

  it("painel_gestor_parceiro_filtrado_pela_carteira", async () => {
    await semearFunil();
    const gestor: AtorPainel = { id: novoId(), perfil: "GESTOR_PARCEIRO", estado: "ATIVO", contasNaCarteira: [ids.contaA, ids.contaB], podeVerPainel: true };

    // Conta fora da carteira: NAO_ENCONTRADO (não revela se existe), no funil e na equipe.
    const fora = await painel().funil(gestor, { ...NOV, agrupamento: "jornada", contaId: ids.contaC });
    expect(fora.ok ? null : fora.erro.codigo).toBe("NAO_ENCONTRADO");
    const foraEquipe = await painel().equipe(gestor, { ...NOV, contaId: novoId() });
    expect(foraEquipe.ok ? null : foraEquipe.erro.codigo).toBe("NAO_ENCONTRADO");

    // Com mais de uma conta na carteira, a conta é obrigatória (o seletor da tela escolhe).
    const semConta = await painel().funil(gestor, { ...NOV, agrupamento: "jornada" });
    expect(semConta.ok ? null : semConta.erro.codigo).toBe("VALIDACAO");

    const contaA = await painel().funil(gestor, { ...NOV, agrupamento: "conta", contaId: ids.contaA });
    if (!contaA.ok) throw new Error(contaA.erro.mensagem);
    expect(contaA.valor.escopo).toBe("CONTAS");
    expect(contaA.valor.linhas.map((l) => l.chave?.id)).toEqual([ids.contaA]);
    expect(contaA.valor.linhas[0]!.atual.entradas).toBe(2);

    // Só uma conta na carteira: ela é a padrão; nada da conta C (AFILIADO) aparece.
    const deUma: AtorPainel = { ...gestor, contasNaCarteira: [ids.contaB] };
    const r = await painel().funil(deUma, { ...NOV, agrupamento: "jornada" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(linhaDe(r.valor, "COMPRADOR_PARCEIRO").atual.entradas).toBe(2);
    expect(linhaDe(r.valor, "AFILIADO").atual.entradas).toBe(0);

    // Sem conta na carteira: falha fechada.
    const vazio = await painel().equipe({ ...gestor, contasNaCarteira: [] }, NOV);
    expect(vazio.ok ? null : vazio.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("gestor_de_afiliados_ve_so_a_jornada_afiliado", async () => {
    await semearFunil();
    const gestor: AtorPainel = { id: novoId(), perfil: "GESTOR_AFILIADOS", estado: "ATIVO", contasNaCarteira: [], podeVerPainel: true };
    const r = await painel().funil(gestor, { ...NOV, agrupamento: "jornada" });
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(r.valor.escopo).toBe("JORNADA");
    expect(r.valor.linhas.map((l) => [l.jornada, l.atual.entradas])).toEqual([["AFILIADO", 3]]);
    const outra = await painel().equipe(gestor, { ...NOV, jornada: "EMPRESA" });
    expect(outra.ok ? null : outra.erro.codigo).toBe("NAO_ENCONTRADO");
  });
});
