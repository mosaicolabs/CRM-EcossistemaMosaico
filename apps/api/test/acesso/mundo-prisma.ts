import type { PrismaClient } from "@mosaico-crm/database";
import { RelogioDoSistema } from "@mosaico-crm/kernel";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { OutboxPrisma } from "../../src/infra/outbox/outbox-prisma.js";
import {
  AuditoriaPrisma,
  ConvidarUsuario,
  CriarPrimeiroCeo,
  DesativarUsuario,
  ObterUsuarioAtual,
  RepositorioUsuariosPrisma,
} from "../../src/modules/acesso/index.js";

/** Os casos de uso ligados aos adaptadores Prisma (usado só em testes de integração). */
export function criarMundoPrisma(prisma: PrismaClient) {
  const relogio = new RelogioDoSistema();
  const deps = {
    uow: new UnidadeDeTrabalhoPrisma(prisma),
    usuarios: new RepositorioUsuariosPrisma(prisma),
    auditoria: new AuditoriaPrisma(relogio),
    outbox: new OutboxPrisma(),
    relogio,
  };
  return {
    obterUsuarioAtual: new ObterUsuarioAtual(deps),
    convidarUsuario: new ConvidarUsuario({ ...deps, contas: { conferirCarteira: async () => "OK" } }),
    desativarUsuario: new DesativarUsuario(deps),
    criarPrimeiroCeo: new CriarPrimeiroCeo(deps),
  };
}
