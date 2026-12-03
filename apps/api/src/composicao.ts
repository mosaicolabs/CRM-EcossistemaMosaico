import { config as carregarDotenv } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pino, type Logger } from "pino";
import type { PrismaClient } from "@mosaico-crm/database";
import { RelogioDoSistema } from "@mosaico-crm/kernel";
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

/** Carrega o `.env` da raiz do repositório (só em desenvolvimento; em produção vem do ambiente). */
export function carregarAmbiente(): void {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  carregarDotenv({ path: path.join(raiz, ".env"), quiet: true });
}

export function criarLogger(nivel = "info"): Logger {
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
