import { config as carregarDotenv } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pino, type Logger } from "pino";
import type { PrismaClient } from "@mosaico-crm/database";
import { RelogioDoSistema, type Id, type Relogio, type Transacao } from "@mosaico-crm/kernel";
import { UnidadeDeTrabalhoPrisma } from "./infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "./infra/outbox/outbox-prisma.js";
import {
  AlterarContasDoGestor,
  AlterarPerfil,
  AuditoriaPrisma,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ListarUsuarios,
  BloquearContaPortal,
  ConvidarContaPortal,
  ListarContasPortal,
  LiberarContaPortal,
  ObterSessaoPortal,
  ObterUsuarioAtual,
  RepositorioContasPortalPrisma,
  RepositorioUsuariosPrisma,
  type ContaParaPortal,
  type ContasParaPortal,
  type DependenciasContasPortal,
  type Usuario,
  type SituacaoDaCarteira,
  type VerificadorDeContas,
} from "./modules/acesso/index.js";
import {
  AlcanceDeLeads,
  AutorizacaoAtendimentoPorAcesso,
  CampanhasPorCatalogo,
  ChavesPorCatalogo,
  ContasPorCatalogo,
  DiretorioUsuariosPorAcesso,
  Distribuicao,
  EntradaDeLeads,
  Entrega,
  Etapas,
  Filas,
  Funis,
  FusoSaoPaulo,
  GerenciarAtendentes,
  GerenciarFilas,
  GerenciarFunis,
  Horario,
  LeitorDeLeads,
  LeadsDoParceiro,
  RepositorioLeadsDoParceiroPrisma,
  Linha,
  BuscarContatos,
  ConsultaLeads,
  NomesPorCatalogo,
  Notas,
  Prazos,
  Tarefas,
  RepositorioTrabalhoPrisma,
  RepositorioAtendimentoPrisma,
  RepositorioDistribuicaoPrisma,
  RepositorioEntradasPrisma,
  RepositorioFunisPrisma,
  SemearAtendimento,
  VerificadorDeFilaPorAtendimento,
  type DependenciasAtendimento,
  type SituacoesDeAvaliacao,
} from "./modules/atendimento/index.js";
import {
  AtendimentoPorModulo,
  ChavesPorCatalogo as ChavesDaCaptacaoPorCatalogo,
  ContadorDeLimitePrisma,
  LeitorAtribuicoesPrisma,
  ReceberLead,
  RepositorioCaptacaoPrisma,
  criarVerificadorAntiRobo,
  type AmbienteDaApi,
  type DependenciasRotasPublicas,
  type VerificadorAntiRobo,
} from "./modules/captacao/index.js";
import {
  AtivarChave,
  AutorizacaoCatalogoPorAcesso,
  ContasParceiroAtivas,
  GerenciarCampanhas,
  GerenciarChaves,
  GerenciarContas,
  GerenciarLandings,
  GerenciarNichos,
  GerenciarOfertas,
  RepositorioCatalogoPrisma,
  ResolverChave,
  SemearCatalogo,
  type DependenciasCatalogo,
  type VerificadorDeFila,
} from "./modules/catalogo/index.js";
import {
  AlcancePorAtendimento,
  AvisosAoParceiro,
  AvisosDeEventos,
  AvisosDoPortal,
  Avisos,
  ContasPortalAtivasPorAcesso,
  EmailFalso,
  EmailResend,
  Notificacoes,
  RepositorioAvisosPortalPrisma,
  RepositorioAvisosPrisma,
  RepositorioEnviosPrisma,
  RepositorioModelosPrisma,
  type EnvioDeEmail,
  type RegistroAvisosParceiro,
  type RegistroNotificacoes,
  type TempoReal,
} from "./modules/notificacoes/index.js";
import type { ConfigApi } from "./http/config.js";
import {
  Empresas,
  LeitorEmpresasPrisma,
  LeitorLandingsPortalPrisma,
  LeitorVendasPortalPrisma,
  LeitorPainelAfiliadosPrisma,
  LeitorPainelPrisma,
  Painel,
  PainelAfiliados,
  PainelDoPortal,
} from "./modules/painel/index.js";
import { CancelarVendaDoLead, RegistrarVenda, RepositorioVendasPrisma } from "./modules/vendas/index.js";
import {
  ConsultasPortal,
  LeadsDaContaPorAtendimento,
  NumerosDaContaPorPainel,
  Portal,
  ReferenciasDaContaPorCatalogo,
} from "./modules/parceiros/index.js";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ContasParceiroPorCatalogo,
  Criterios,
  Decisoes,
  Entrevistas,
  LeitorDeAfiliadoPorAtendimento,
  ContasParaDirecionar,
  Liberacoes,
  Reaberturas,
  SistemaComercialManual,
  RegrasNota,
  RepositorioAfiliadosPrisma,
  SemearCriterios,
  SituacoesDeAvaliacaoPrisma,
  type DependenciasAfiliados,
} from "./modules/afiliados/index.js";

/** Carrega o `.env` da raiz do repositório (só em desenvolvimento; em produção vem do ambiente). */
export function carregarAmbiente(): void {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  carregarDotenv({ path: path.join(raiz, ".env"), quiet: true });
}

export function criarLogger(nivel: string): Logger {
  return pino({ level: nivel, redact: ["req.headers", "res.headers", "*.email", "*.nome"] });
}

/** Porta `VerificadorDeContas` do `acesso`, respondida pelo repositório do `catalogo`. */
class ContasDoCatalogoParaAcesso implements VerificadorDeContas {
  private readonly catalogo: RepositorioCatalogoPrisma;
  constructor(prisma: PrismaClient) {
    this.catalogo = new RepositorioCatalogoPrisma(prisma);
  }

  async conferirCarteira(ids: readonly Id[], tx: Transacao): Promise<SituacaoDaCarteira> {
    const unicos = [...new Set(ids)];
    const achadas = await this.catalogo.buscarContasPorIds(unicos, tx);
    if (achadas.length !== unicos.length) return "INEXISTENTE";
    return achadas.every((c) => c.tipo === "PARCEIRO") ? "OK" : "NAO_PARCEIRA";
  }
}

/** Liga os casos de uso do módulo `acesso` aos adaptadores Prisma reais. */
export function criarComposicaoAcesso(prisma: PrismaClient) {
  const relogio = new RelogioDoSistema();
  const usuarios = new RepositorioUsuariosPrisma(prisma);
  const deps = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    usuarios,
    auditoria: new AuditoriaPrisma(relogio),
    outbox: new OutboxPrisma(),
    relogio,
  };
  const depsComContas = { ...deps, contas: new ContasDoCatalogoParaAcesso(prisma) };
  return {
    relogio,
    usuarios,
    casosDeUso: {
      obterUsuarioAtual: new ObterUsuarioAtual(deps),
      // As contas da carteira existem e são de PARCEIRO? Pergunta ao `catalogo` pelo repositório do
      // index dele (sem ciclo entre módulos). A mesma regra vale para convite, perfil e contas.
      convidarUsuario: new ConvidarUsuario(depsComContas),
      alterarPerfil: new AlterarPerfil(depsComContas),
      alterarContas: new AlterarContasDoGestor(depsComContas),
      desativarUsuario: new DesativarUsuario(deps),
      listarUsuarios: new ListarUsuarios(deps),
    },
    criarPrimeiroCeo: new CriarPrimeiroCeo(deps),
  };
}

/**
 * Vendas do módulo `vendas` (plano 006, Tarefa C) com os adaptadores Prisma. O atendimento recebe só
 * o cancelamento, por porta, e o parceiro recebe o registro: os dois na mesma transação do movimento.
 */
function criarVendasPrisma(prisma: PrismaClient, relogio: Relogio) {
  const repo = new RepositorioVendasPrisma(prisma);
  return {
    registrar: new RegistrarVenda({ repo, auditoria: new AuditoriaPrisma(relogio), outbox: new OutboxPrisma(), relogio }),
    cancelar: new CancelarVendaDoLead({ repo, auditoria: new AuditoriaPrisma(relogio), relogio }),
  };
}

/**
 * Liga o módulo `atendimento` (filas, carteiras, horários, funis, etapas, leads, distribuição e
 * prazos) aos adaptadores
 * Prisma. Usuários vêm do `acesso` e contas, campanhas e chaves do `catalogo`, sempre pelos index.
 */
export function criarComposicaoAtendimento(
  prisma: PrismaClient,
  opcoes: { relogio?: Relogio; situacoes?: SituacoesDeAvaliacao } = {},
) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  // A situação da avaliação vem do `afiliados` pela porta (Tarefa F); o atendimento não lê o schema dele.
  const situacoes = opcoes.situacoes ?? new SituacoesDeAvaliacaoPrisma(prisma);
  const catalogo = new RepositorioCatalogoPrisma(prisma);
  const vendas = criarVendasPrisma(prisma, relogio);
  const deps: DependenciasAtendimento<Usuario> = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioAtendimentoPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAtendimentoPorAcesso(),
    usuarios: new DiretorioUsuariosPorAcesso(new RepositorioUsuariosPrisma(prisma)),
    contas: new ContasPorCatalogo(catalogo),
    chaves: new ChavesPorCatalogo(catalogo),
    campanhas: new CampanhasPorCatalogo(catalogo),
    funis: new RepositorioFunisPrisma(prisma),
    distribuicao: new RepositorioDistribuicaoPrisma(prisma),
    entradas: new RepositorioEntradasPrisma(prisma),
    trabalho: new RepositorioTrabalhoPrisma(prisma),
    outbox: new OutboxPrisma(),
    fuso: new FusoSaoPaulo(),
    relogio,
    // Cancelamento da venda ativa quando a correção tira o lead de GANHO (mesma transação, plano 006 C).
    vendas: {
      cancelarDoLead: async (tx, leadId, motivo, atorId, requestId) => {
        await vendas.cancelar.executar(tx, { leadId, motivo, atorId, requestId });
      },
    },
  };
  const filas = new Filas(deps);
  const distribuicao = new Distribuicao(deps);
  return {
    casosDeUso: {
      filas: new GerenciarFilas(deps),
      atendentes: new GerenciarAtendentes(deps),
      funis: new GerenciarFunis(deps),
      etapas: new Etapas(deps),
      entrega: new Entrega(deps),
      distribuicao,
      tarefas: new Tarefas(deps),
      linha: new Linha(deps),
      // A ficha lê a atribuição de mídia da `captacao` pelo leitor público dela (sem ciclo entre módulos).
      // Os nomes dos filtros da fila vêm do `catalogo` pelo repositório do index dele.
      leads: new ConsultaLeads(deps, new LeitorAtribuicoesPrisma(prisma), new NomesPorCatalogo(catalogo)),
      notas: new Notas(deps),
      contatos: new BuscarContatos(deps, new LeitorAtribuicoesPrisma(prisma), new NomesPorCatalogo(catalogo), situacoes),
      relogio,
    },
    filas,
    distribuicao,
    // Leitura pública de um lead (sem repositório): o `afiliados` a usa para a avaliação (Fase 2).
    leitorDeLeads: new LeitorDeLeads(deps),
    // Leads ENTREGUES ao parceiro (Tarefa B): leitura pública, só para o `parceiros`.
    leadsDoParceiro: new LeadsDoParceiro({
      repo: new RepositorioLeadsDoParceiroPrisma(prisma),
      nomes: new NomesPorCatalogo(catalogo),
      fuso: deps.fuso,
    }),
    prazos: new Prazos(deps),
    relogio,
    funis: new Funis(deps),
    horario: new Horario(deps),
    semearAtendimento: new SemearAtendimento(deps),
    entradaDeLeads: new EntradaDeLeads(deps),
    verificadorDeFila: new VerificadorDeFilaPorAtendimento(filas),
    alcance: new AlcanceDeLeads(deps),
  };
}

/**
 * Liga o módulo `catalogo` aos adaptadores Prisma. O verificador de fila padrão é o real, do
 * `atendimento`: a chave só ativa com fila operando, da mesma jornada e conta, e com responsável.
 */
export function criarComposicaoCatalogo(
  prisma: PrismaClient,
  opcoes: { relogio?: Relogio; verificadorDeFila?: VerificadorDeFila } = {},
) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const repo = new RepositorioCatalogoPrisma(prisma);
  const deps: DependenciasCatalogo = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo,
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoCatalogoPorAcesso(),
    verificadorDeFila:
      opcoes.verificadorDeFila ?? criarComposicaoAtendimento(prisma, { relogio }).verificadorDeFila,
    relogio,
  };
  const chaves = new GerenciarChaves(deps);
  return {
    casosDeUso: {
      contas: new GerenciarContas(deps),
      ofertas: new GerenciarOfertas(deps),
      campanhas: new GerenciarCampanhas(deps),
      nichos: new GerenciarNichos(deps),
      landings: new GerenciarLandings(deps),
      chaves,
      ativarChave: new AtivarChave(deps),
    },
    resolverChave: new ResolverChave(deps),
    semearCatalogo: new SemearCatalogo(deps),
  };
}

/**
 * Liga o módulo `captacao` (porta pública de leads): chave pelo `catalogo`, entrada pelo
 * `atendimento`, tudo na mesma unidade de trabalho. O anti-robô vem do ambiente: o adaptador de
 * teste só existe em `development`/`test`; em `production` esta função LANÇA e a API não sobe (D8).
 * O aceite `PENDENTE` só é aceito em `development`/`test` (D13).
 */
export function criarComposicaoCaptacao(
  prisma: PrismaClient,
  opcoes: { ambiente: AmbienteDaApi; relogio?: Relogio; antiRobo?: VerificadorAntiRobo },
): DependenciasRotasPublicas & { receberLead: ReceberLead } {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const antiRobo = opcoes.antiRobo ?? criarVerificadorAntiRobo(opcoes.ambiente);
  const atendimento = criarComposicaoAtendimento(prisma, { relogio });
  const catalogo = criarComposicaoCatalogo(prisma, { relogio, verificadorDeFila: atendimento.verificadorDeFila });
  const receberLead = new ReceberLead({
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioCaptacaoPrisma(),
    chaves: new ChavesDaCaptacaoPorCatalogo(catalogo.resolverChave),
    atendimento: new AtendimentoPorModulo(atendimento.entradaDeLeads),
    antiRobo,
    outbox: new OutboxPrisma(),
    relogio,
    politica: { aceitaVersaoPendente: opcoes.ambiente === "development" || opcoes.ambiente === "test" },
  });
  return { receberLead, contador: new ContadorDeLimitePrisma(prisma), relogio };
}

/**
 * Liga o módulo `notificacoes` (T1.8). A visibilidade dos leads vem do `atendimento` (mesma regra
 * da fila e da ficha). O `tempoReal` muda conforme o processo: no worker, o `NOTIFY` do PostgreSQL
 * (`TempoRealPorNotify`); na API, que só lista e marca avisos, ele não é usado para avisos.
 */
export function criarComposicaoNotificacoes(
  prisma: PrismaClient,
  opcoes: { tempoReal: TempoReal; registro?: RegistroNotificacoes; relogio?: Relogio },
) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const repositorio = new RepositorioAvisosPrisma(prisma);
  const alcance = new AlcancePorAtendimento(criarComposicaoAtendimento(prisma, { relogio }).alcance);
  const notificacoes = new Notificacoes({
    avisos: repositorio,
    alcance,
    tempoReal: opcoes.tempoReal,
    relogio,
    ...(opcoes.registro ? { registro: opcoes.registro } : {}),
  });
  return {
    notificacoes,
    avisosDeEventos: new AvisosDeEventos({ notificacoes, alcance }),
    casosDeUso: { avisos: new Avisos({ avisos: repositorio, relogio }) },
  };
}

/**
 * Adaptador de e-mail conforme a config (D15). `falso` é o padrão: não envia nada. `resend` só com
 * chave e remetente, que a config já exige antes de chegar aqui.
 */
export function criarEnvioDeEmail(email: ConfigApi["email"], registro?: RegistroAvisosParceiro): EnvioDeEmail {
  return email.provedor === "resend"
    ? new EmailResend({ chave: email.chave, remetente: email.remetente })
    : new EmailFalso(registro);
}

/**
 * Liga os avisos ao parceiro (plano 006, Tarefa D): portal e e-mail. Quem recebe vem do `acesso`
 * (conta de portal ATIVA) e do `catalogo` (nível), pelas APIs públicas. O `urlPortal` vem de
 * `CRM_PORTAL_URL_PUBLICA`; sem ele o e-mail não sai, e o aviso no portal segue.
 */
export function criarComposicaoAvisosParceiro(
  prisma: PrismaClient,
  opcoes: { email: EnvioDeEmail; urlPortal?: string; relogio?: Relogio; registro?: RegistroAvisosParceiro },
) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const contasPortal = criarComposicaoContasPortal(prisma);
  const avisosPortal = new RepositorioAvisosPortalPrisma(prisma);
  return {
    avisosAoParceiro: new AvisosAoParceiro({
      avisosPortal,
      modelos: new RepositorioModelosPrisma(prisma),
      envios: new RepositorioEnviosPrisma(prisma),
      email: opcoes.email,
      contas: new ContasPortalAtivasPorAcesso({ contasPortal: contasPortal.contasPortal, contas: contasPortal.contasParaPortal }),
      relogio,
      ...(opcoes.urlPortal ? { urlPortal: opcoes.urlPortal } : {}),
      ...(opcoes.registro ? { registro: opcoes.registro } : {}),
    }),
    avisosDoPortal: new AvisosDoPortal({ avisosPortal, relogio }),
  };
}

/**
 * Liga o módulo `painel` (T1.9) ao leitor SQL das visões `painel.funil` e `painel.equipe` (R6:
 * a única leitura entre schemas, e só dentro das visões).
 */
export function criarComposicaoPainel(prisma: PrismaClient, opcoes: { relogio?: Relogio } = {}) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  return {
    casosDeUso: {
      painel: new Painel({ leitor: new LeitorPainelPrisma(prisma), relogio }),
      empresas: new Empresas({ leitor: new LeitorEmpresasPrisma(prisma) }),
      afiliados: new PainelAfiliados({ leitor: new LeitorPainelAfiliadosPrisma(prisma) }),
    },
    // Painel do portal do parceiro (Tarefa B): funil com escopo da conta e as landings pela visão.
    painelDoPortal: new PainelDoPortal({
      leitor: new LeitorPainelPrisma(prisma),
      landings: new LeitorLandingsPortalPrisma(prisma),
      vendas: new LeitorVendasPortalPrisma(prisma),
      relogio,
    }),
  };
}

/**
 * Liga o módulo `afiliados` (Fase 2, Tarefa A): critérios, avaliação e o seed dos critérios. A
 * leitura do lead vem do `atendimento` pela API pública (`LeitorDeLeads`), nunca pelas tabelas dele.
 */
export function criarComposicaoAfiliados(
  prisma: PrismaClient,
  opcoes: { leitorDeLeads: Pick<LeitorDeLeads<{ id: Id }>, "lerLead" | "lerDadosAfiliado">; relogio?: Relogio },
) {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const deps: DependenciasAfiliados = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    repo: new RepositorioAfiliadosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(opcoes.leitorDeLeads),
    // O `AfiliadoAprovado` vai pelo outbox na transação da decisão; as contas de parceiro vêm da
    // leitura pública do `catalogo` (nunca das tabelas dele).
    outbox: new OutboxPrisma(),
    // Liberação manual (Tarefa D): adaptador sem rede; a automação (T7.4) troca só este adaptador.
    sistemaComercial: new SistemaComercialManual(),
    contas: new ContasParceiroPorCatalogo(new ContasParceiroAtivas(new RepositorioCatalogoPrisma(prisma))),
    relogio,
  };
  return {
    casosDeUso: {
      criterios: new Criterios(deps),
      avaliacao: new Avaliacao(deps),
      regras: new RegrasNota(deps),
      entrevistas: new Entrevistas(deps),
      decisoes: new Decisoes(deps),
      reaberturas: new Reaberturas(deps),
      liberacoes: new Liberacoes(deps),
      contas: new ContasParaDirecionar(deps),
    },
    semearCriterios: new SemearCriterios(deps),
  };
}

/** Porta `ContasParaPortal` do `acesso`, respondida pelo repositório do `catalogo` (nome e nível). */
class ContasDoCatalogoParaPortal implements ContasParaPortal {
  private readonly catalogo: RepositorioCatalogoPrisma;
  constructor(prisma: PrismaClient) {
    this.catalogo = new RepositorioCatalogoPrisma(prisma);
  }

  async buscar(contaId: Id, tx?: Transacao): Promise<ContaParaPortal | null> {
    const [conta] = await this.catalogo.buscarContasPorIds([contaId], tx);
    if (!conta) return null;
    return { id: conta.id, tipo: conta.tipo, nome: conta.nome, nivelPortal: conta.nivelPortal };
  }
}

/**
 * Liga o portal do parceiro (plano 006, Tarefa A): contas de portal (gerenciadas pelo CEO) e a
 * sessão do portal. A identidade do app Clerk do PORTAL é montada no ponto de entrada (server e
 * worker), só quando há `CRM_PORTAL_CLERK_SECRET_KEY`.
 */
export function criarComposicaoContasPortal(prisma: PrismaClient) {
  const relogio = new RelogioDoSistema();
  const contasPortal = new RepositorioContasPortalPrisma(prisma);
  const deps: DependenciasContasPortal = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    contasPortal,
    contas: new ContasDoCatalogoParaPortal(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    outbox: new OutboxPrisma(),
    relogio,
  };
  return {
    contasPortal,
    contasParaPortal: deps.contas,
    casosDeUso: {
      convidar: new ConvidarContaPortal(deps),
      liberar: new LiberarContaPortal(deps),
      bloquear: new BloquearContaPortal(deps),
      listar: new ListarContasPortal(deps),
      obterSessao: new ObterSessaoPortal(deps),
    },
  };
}

/**
 * Liga as leituras do portal do parceiro (plano 006, Tarefa B). Lê leads pelo `atendimento`,
 * números pelo `painel` e landings/campanhas/nichos pelo `catalogo`, sempre pelas APIs públicas.
 */
export function criarComposicaoParceiros(
  prisma: PrismaClient,
  opcoes: { relogio?: Relogio } = {},
): { consultas: ConsultasPortal; acoes: Portal } {
  const relogio = opcoes.relogio ?? new RelogioDoSistema();
  const atendimento = criarComposicaoAtendimento(prisma, { relogio });
  return {
    consultas: new ConsultasPortal({
      leads: new LeadsDaContaPorAtendimento(atendimento.leadsDoParceiro),
      numeros: new NumerosDaContaPorPainel(criarComposicaoPainel(prisma, { relogio }).painelDoPortal),
      referencias: new ReferenciasDaContaPorCatalogo(new RepositorioCatalogoPrisma(prisma)),
    }),
    acoes: new Portal({
      uow: new UnidadeDeTrabalhoPrisma(prisma),
      etapas: atendimento.casosDeUso.etapas,
      registrarVenda: criarVendasPrisma(prisma, relogio).registrar,
    }),
  };
}
