import { config as carregarDotenv } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pino, type Logger } from "pino";
import type { PrismaClient } from "@mosaico-crm/database";
import { RelogioDoSistema, type Relogio } from "@mosaico-crm/kernel";
import { UnidadeDeTrabalhoPrisma } from "./infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "./infra/outbox/outbox-prisma.js";
import {
  AlterarPerfil,
  AuditoriaPrisma,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ListarUsuarios,
  ObterUsuarioAtual,
  RepositorioUsuariosPrisma,
} from "./modules/acesso/index.js";
import {
  AtivarChave,
  AutorizacaoCatalogoPorAcesso,
  GerenciarCampanhas,
  GerenciarChaves,
  GerenciarContas,
  GerenciarLandings,
  GerenciarNichos,
  GerenciarOfertas,
  RepositorioCatalogoPrisma,
  ResolverChave,
  SemearCatalogo,
  VerificadorDeFilaFechado,
  type DependenciasCatalogo,
  type VerificadorDeFila,
} from "./modules/catalogo/index.js";

/** Carrega o `.env` da raiz do repositório (só em desenvolvimento; em produção vem do ambiente). */
export function carregarAmbiente(): void {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  carregarDotenv({ path: path.join(raiz, ".env"), quiet: true });
}

export function criarLogger(nivel: string): Logger {
  return pino({ level: nivel, redact: ["req.headers", "res.headers", "*.email", "*.nome"] });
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
  return {
    relogio,
    usuarios,
    casosDeUso: {
      obterUsuarioAtual: new ObterUsuarioAtual(deps),
      convidarUsuario: new ConvidarUsuario(deps),
      alterarPerfil: new AlterarPerfil(deps),
      desativarUsuario: new DesativarUsuario(deps),
      listarUsuarios: new ListarUsuarios(deps),
    },
    criarPrimeiroCeo: new CriarPrimeiroCeo(deps),
  };
}

/**
 * Liga o módulo `catalogo` aos adaptadores Prisma. Até a Tarefa C ligar o `atendimento`, o
 * verificador de fila é o fechado: nenhuma chave pode ser ativada (falha fechada).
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
    verificadorDeFila: opcoes.verificadorDeFila ?? new VerificadorDeFilaFechado(),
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
