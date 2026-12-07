import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { TOKEN_ANTIROBO_DE_TESTE, VERSAO_ACEITE_PENDENTE } from "@mosaico-crm/contracts";
import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, RelogioDoSistema, type Id, type Relogio } from "@mosaico-crm/kernel";
import { carregarAmbiente, criarComposicaoAtendimento, criarComposicaoCaptacao, criarComposicaoCatalogo } from "../composicao.js";
import { RepositorioUsuariosPrisma, type Usuario } from "../modules/acesso/index.js";
import {
  DiretorioUsuariosPorAcesso,
  EXEMPLO_FICTICIO_HORARIO,
  EXEMPLO_FICTICIO_PRAZO_MIN,
  RepositorioAtendimentoPrisma,
  type Atendente,
} from "../modules/atendimento/index.js";
import { lerConfigApi } from "../http/config.js";

/**
 * Seed de DEMONSTRAÇÃO do portal do parceiro (plano 006, Tarefa H). Só para `development`/`test`:
 * recusa `NODE_ENV=production` antes de tocar no banco. Para cada conta de parceiro já existente no
 * catálogo (Canella & Santos, AVENOS e Free Automóveis), garante oferta, campanha, nicho, fila e
 * chave com nomes EXEMPLO FICTÍCIO, recebe 6 leads de comprador pela porta `ReceberLead` e entrega 3
 * ao parceiro. Não cria conta de parceiro, não define nível do portal e não convida ninguém.
 *
 * Idempotente: cada passo é um "garantir" (procura pelo nome ou pela chave e só cria o que falta) e os
 * leads usam chave de idempotência fixa, então rodar de novo não duplica nada. Logs só com ids,
 * contagens e códigos de erro: nunca nome, telefone ou e-mail.
 */

export const PARCEIROS_DEMO = ["Canella & Santos", "AVENOS", "Free Automóveis"] as const;
const PREFIXO = "EXEMPLO FICTÍCIO";
const NOME_OFERTA = `${PREFIXO} Oferta`;
const NOME_CAMPANHA = `${PREFIXO} Campanha`;
const NOME_NICHO = `${PREFIXO} Nicho`;
const ROTULO_CHAVE = `${PREFIXO} Chave`;
const LEADS_POR_CONTA = 6;
const ENTREGUES_POR_CONTA = 3;
const DIAS_ATE_ACOMPANHAMENTO = 3;
const LIMITE_LISTAGEM = 200;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

type Catalogo = ReturnType<typeof criarComposicaoCatalogo>["casosDeUso"];
type CasosAtendimento = ReturnType<typeof criarComposicaoAtendimento>["casosDeUso"];

export interface DepsSemearDemo {
  /** CEO ativo: ator de todos os passos (catálogo, fila, leads e entrega). `null` recusa a execução. */
  ceo: Usuario | null;
  relogio: Relogio;
  catalogo: Pick<Catalogo, "contas" | "ofertas" | "campanhas" | "nichos" | "chaves" | "ativarChave">;
  atendimento: Pick<CasosAtendimento, "filas" | "atendentes" | "entrega" | "contatos">;
  lerAtendente: (usuarioId: Id) => Promise<Atendente | null>;
  receberLead: ReturnType<typeof criarComposicaoCaptacao>["receberLead"];
}

interface Resumo {
  criados: number;
  leads: number;
  entregues: number;
  jaEntregues: number;
  falhas: number;
}

/**
 * Id determinístico (UUID v5-like) a partir de uma parte textual. Sem ele, cada rodada geraria
 * outra chave de idempotência e duplicaria os leads.
 */
export function idDemo(parte: string): Id {
  const h = createHash("sha256").update(`semear-demo-portal:v1:${parte}`).digest("hex");
  const variante = ((Number.parseInt(h.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}` as Id;
}

/** Número sequencial do lead: contas em ordem (Canella 1–6, AVENOS 7–12, Free 13–18). */
function numeroDoLead(indiceConta: number, k: number): number {
  return indiceConta * LEADS_POR_CONTA + k;
}

function dadosDoLead(n: number) {
  return {
    nome: `${PREFIXO} Lead ${n}`,
    telefone: `+55 11 90000-00${String(n).padStart(2, "0")}`,
    email: `lead-${n}@example.com`,
    respostas: { exemplo_1: PREFIXO, exemplo_2: PREFIXO },
  };
}

/** CEO configura o próprio horário de trabalho (EXEMPLO FICTÍCIO) só se não houver nenhum: sem ele a chave não ativa. */
async function garantirHorarioDoCeo(deps: DepsSemearDemo, ceo: Usuario, requestId: string, escrever: (t: string) => void): Promise<boolean> {
  const atual = await deps.lerAtendente(ceo.id);
  if (atual?.horarioTrabalho && atual.horarioTrabalho.length > 0) return true;
  const r = await deps.atendimento.atendentes.definirHorarioTrabalho(ceo, {
    usuarioId: ceo.id,
    intervalos: [...EXEMPLO_FICTICIO_HORARIO],
    requestId,
  });
  if (!r.ok) {
    escrever(`Falha (horário do CEO): ${r.erro.codigo}.`);
    return false;
  }
  escrever("Horário de trabalho do CEO: EXEMPLO FICTÍCIO (8h–18h, seg–sex), porque não havia horário configurado.");
  return true;
}

async function semearConta(
  deps: DepsSemearDemo,
  ator: Usuario,
  conta: { id: Id; nome: string },
  indice: number,
  requestId: string,
  escrever: (t: string) => void,
): Promise<Resumo> {
  const r: Resumo = { criados: 0, leads: 0, entregues: 0, jaEntregues: 0, falhas: 0 };
  const falhou = (etapa: string, codigo: string): Resumo => {
    r.falhas += 1;
    escrever(`Falha (${etapa}) na conta ${conta.id}: ${codigo}.`);
    return r;
  };
  const { catalogo, atendimento } = deps;

  const ofertas = await catalogo.ofertas.listar(ator, { contaId: conta.id, limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!ofertas.ok) return falhou("oferta", ofertas.erro.codigo);
  let oferta = ofertas.valor.itens.find((o) => o.nome === NOME_OFERTA && o.jornada === "COMPRADOR_PARCEIRO");
  if (!oferta) {
    const criada = await catalogo.ofertas.criar(ator, {
      contaId: conta.id,
      nome: NOME_OFERTA,
      jornada: "COMPRADOR_PARCEIRO",
      requestId,
    });
    if (!criada.ok) return falhou("oferta", criada.erro.codigo);
    oferta = criada.valor;
    r.criados += 1;
  }

  const campanhas = await catalogo.campanhas.listar(ator, { ofertaId: oferta.id, limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!campanhas.ok) return falhou("campanha", campanhas.erro.codigo);
  let campanha = campanhas.valor.itens.find((c) => c.nome === NOME_CAMPANHA);
  if (!campanha) {
    const criada = await catalogo.campanhas.criar(ator, { ofertaId: oferta.id, nome: NOME_CAMPANHA, requestId });
    if (!criada.ok) return falhou("campanha", criada.erro.codigo);
    campanha = criada.valor;
    r.criados += 1;
  }

  const nichos = await catalogo.nichos.listar(ator, { campanhaId: campanha.id, limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!nichos.ok) return falhou("nicho", nichos.erro.codigo);
  let nicho = nichos.valor.itens.find((n) => n.nome === NOME_NICHO);
  if (!nicho) {
    const criado = await catalogo.nichos.criar(ator, { campanhaId: campanha.id, nome: NOME_NICHO, requestId });
    if (!criado.ok) return falhou("nicho", criado.erro.codigo);
    nicho = criado.valor;
    r.criados += 1;
  }

  // Fila própria da conta (a reserva não atende chave). Só configura a fila EXEMPLO quando ela não está ativa.
  const nomeFila = `${PREFIXO} Fila · ${conta.nome}`;
  const filas = await atendimento.filas.listar(ator, { limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!filas.ok) return falhou("fila", filas.erro.codigo);
  let fila = filas.valor.itens.find((f) => f.nome === nomeFila);
  if (!fila) {
    const criada = await atendimento.filas.criar(ator, { nome: nomeFila, jornada: "COMPRADOR_PARCEIRO", contas: [conta.id], requestId });
    if (!criada.ok) return falhou("fila", criada.erro.codigo);
    fila = criada.valor;
    r.criados += 1;
  }
  if (fila.estado !== "ATIVA") {
    const horario = await atendimento.filas.definirHorario(ator, { filaId: fila.id, intervalos: [...EXEMPLO_FICTICIO_HORARIO], requestId });
    if (!horario.ok) return falhou("fila", horario.erro.codigo);
    const prazo = await atendimento.filas.definirPrazo(ator, { filaId: fila.id, minutos: EXEMPLO_FICTICIO_PRAZO_MIN, requestId });
    if (!prazo.ok) return falhou("fila", prazo.erro.codigo);
    const ativa = await atendimento.filas.ativar(ator, { filaId: fila.id, requestId });
    if (!ativa.ok) return falhou("fila", ativa.erro.codigo);
    fila = ativa.valor;
  }
  const membro = await atendimento.filas.adicionarMembro(ator, { filaId: fila.id, usuarioId: ator.id, requestId });
  if (!membro.ok && membro.erro.detalhes?.["motivo"] !== "MEMBRO_JA_NA_FILA") return falhou("membro da fila", membro.erro.codigo);

  const chaves = await catalogo.chaves.listar(ator, { ofertaId: oferta.id, limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!chaves.ok) return falhou("chave", chaves.erro.codigo);
  let chave = chaves.valor.itens.find((c) => c.rotulo === ROTULO_CHAVE);
  if (!chave) {
    const criada = await catalogo.chaves.criar(ator, {
      ofertaId: oferta.id,
      rotulo: ROTULO_CHAVE,
      campanhaId: campanha.id,
      nichoId: nicho.id,
      filaId: fila.id,
      requestId,
    });
    if (!criada.ok) return falhou("chave", criada.erro.codigo);
    chave = criada.valor;
    r.criados += 1;
    const ativa = await catalogo.ativarChave.executar(ator, { chaveId: chave.id, requestId });
    if (!ativa.ok) return falhou("ativar chave", ativa.erro.codigo);
    chave = ativa.valor;
  } else if (chave.estado !== "ATIVA") {
    // Chave existente e inativa não é mexida pelo seed: quem decidiu desativá-la é o CEO.
    return falhou("chave", "CHAVE_INATIVA_EXISTENTE");
  }

  const leadIds: Id[] = [];
  for (let k = 1; k <= LEADS_POR_CONTA; k++) {
    const n = numeroDoLead(indice, k);
    const dados = dadosDoLead(n);
    const recebido = await deps.receberLead.executar(
      {
        chaveFormulario: chave.valor,
        idempotencia: idDemo(`lead:${n}`),
        dados: { nome: dados.nome, telefone: dados.telefone, email: dados.email, respostas: dados.respostas },
        aceite: { versao: VERSAO_ACEITE_PENDENTE },
        antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE },
      },
      { requestId, ip: null },
    );
    if (!recebido.ok) return falhou(`lead ${n}`, recebido.erro.codigo);
    // O `ReceberLead` devolve só o protocolo: o id do lead vem da busca de contatos pelo e-mail fictício.
    const busca = await atendimento.contatos.buscar(ator, {
      jornada: "COMPRADOR_PARCEIRO",
      contaId: conta.id,
      busca: dados.email,
      pagina: 1,
    });
    if (!busca.ok) return falhou(`localizar lead ${n}`, busca.erro.codigo);
    if (busca.valor.itens.length !== 1) return falhou(`localizar lead ${n}`, "NAO_UNICO");
    leadIds.push(busca.valor.itens[0]!.leadId);
    r.leads += 1;
  }

  const acompanharEm = new Date(deps.relogio.agora().getTime() + DIAS_ATE_ACOMPANHAMENTO * MS_POR_DIA);
  for (const leadId of leadIds.slice(0, ENTREGUES_POR_CONTA)) {
    const entregue = await atendimento.entrega.entregar(leadId, ator, { acompanharEm, requestId });
    if (entregue.ok) {
      r.entregues += 1;
    } else if (entregue.erro.detalhes?.["motivo"] === "LEAD_JA_ENTREGUE") {
      r.jaEntregues += 1;
    } else {
      return falhou("entregar lead", entregue.erro.codigo);
    }
  }

  escrever(
    `Conta ${conta.id}: ${r.criados} itens criados; ${r.leads} leads garantidos; ${r.entregues} entregues agora; ${r.jaEntregues} já entregues.`,
  );
  return r;
}

/**
 * Roda o seed de demonstração. Devolve 0 quando tudo que existia foi garantido (contas de parceiro
 * ausentes são puladas e informadas) e 1 quando algum passo falhou ou não há CEO ativo.
 */
export async function executarSemearDemoPortal(deps: DepsSemearDemo, escrever: (texto: string) => void): Promise<number> {
  const ceo = deps.ceo;
  if (!ceo) {
    escrever("Falha: não há CEO ativo. Crie o primeiro CEO antes (criar-primeiro-ceo).");
    return 1;
  }
  const requestId = novoId();
  if (!(await garantirHorarioDoCeo(deps, ceo, requestId, escrever))) return 1;

  const contas = await deps.catalogo.contas.listar(ceo, { tipo: "PARCEIRO", limite: LIMITE_LISTAGEM, deslocamento: 0 });
  if (!contas.ok) {
    escrever(`Falha (contas de parceiro): ${contas.erro.codigo}.`);
    return 1;
  }
  const porNome = new Map(contas.valor.itens.map((c) => [c.nome, c] as const));

  let falhas = 0;
  for (const [indice, nome] of PARCEIROS_DEMO.entries()) {
    const conta = porNome.get(nome);
    if (!conta) {
      escrever(`Conta de parceiro "${nome}" não encontrada no catálogo: pulada (a CLI não cria conta de parceiro).`);
      continue;
    }
    const resumo = await semearConta(deps, ceo, conta, indice, requestId, escrever);
    falhas += resumo.falhas;
  }
  return falhas > 0 ? 1 : 0;
}

/** Monta as dependências com os adaptadores Prisma reais (módulos pelos index, sem ler tabela de outro módulo). */
export async function montarDepsSemearDemo(
  prisma: PrismaClient,
  opcoes: { ambiente: "development" | "test" | "production"; relogio?: Relogio },
): Promise<DepsSemearDemo> {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const catalogo = criarComposicaoCatalogo(prisma, { relogio }).casosDeUso;
  const atendimento = criarComposicaoAtendimento(prisma, { relogio }).casosDeUso;
  const captacao = criarComposicaoCaptacao(prisma, { ambiente: opcoes.ambiente, relogio });
  const ceo = await new DiretorioUsuariosPorAcesso(new RepositorioUsuariosPrisma(prisma)).primeiroCeoAtivo();
  const atendimentoRepo = new RepositorioAtendimentoPrisma(prisma);
  return {
    ceo,
    relogio,
    catalogo,
    atendimento,
    lerAtendente: (usuarioId) => atendimentoRepo.buscarAtendente(usuarioId),
    receberLead: captacao.receberLead,
  };
}

/**
 * Entrada da CLI com o ambiente e a saída injetados (testável). Recusa `NODE_ENV=production`
 * antes de ler a configuração e de abrir o banco; só roda com `development` ou `test` explícitos.
 */
export async function executarCliSemearDemo(
  env: Record<string, string | undefined>,
  escrever: (texto: string) => void,
  opcoes: { criarPrisma?: (url: string) => PrismaClient } = {},
): Promise<number> {
  if (env["NODE_ENV"] === "production") {
    escrever("Recusado: semear-demo-portal não roda com NODE_ENV=production.");
    return 1;
  }
  let config;
  try {
    config = lerConfigApi(env, { exigirServicos: false });
  } catch (erro) {
    escrever(erro instanceof Error ? erro.message : "Configuração inválida.");
    return 1;
  }
  if (config.ambiente !== "development" && config.ambiente !== "test") {
    escrever("Recusado: NODE_ENV precisa ser development ou test (sem NODE_ENV vale production).");
    return 1;
  }
  if (!config.databaseUrl) {
    escrever("Configuração inválida ou ausente nas variáveis: DATABASE_URL.");
    return 1;
  }
  const prisma = (opcoes.criarPrisma ?? criarClientePrisma)(config.databaseUrl);
  try {
    const deps = await montarDepsSemearDemo(prisma, { ambiente: config.ambiente });
    return await executarSemearDemoPortal(deps, escrever);
  } catch {
    escrever("Falha: erro inesperado.");
    return 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  carregarAmbiente();
  process.exit(await executarCliSemearDemo(process.env, (t) => console.log(t)));
}
