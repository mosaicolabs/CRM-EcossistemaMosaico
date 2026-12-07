import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok } from "@mosaico-crm/kernel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import {
  ConflitoDeUnicidade,
  RepositorioContasPortalPrisma,
  type ContaPortal,
} from "../../src/modules/acesso/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE acesso.conta_portal`;
});

const INICIO = new Date("2026-12-07T12:00:00.000Z");

function contaDeTeste(parcial: Partial<ContaPortal> = {}): ContaPortal {
  return {
    id: novoId(),
    contaId: novoId(),
    email: `${novoId().slice(0, 8)}@exemplo.test`,
    idExterno: null,
    estado: "CONVIDADA",
    criadoEm: INICIO,
    atualizadoEm: INICIO,
    ...parcial,
  };
}

describe("acesso.contas_portal.prisma", () => {
  it("repositorio_contas_portal_prisma_respeita_unicidade", async () => {
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const repo = new RepositorioContasPortalPrisma(prisma);
    const gravar = (c: ContaPortal) => uow.executar(async (tx) => {
      await repo.salvar(tx, c);
      return ok(null);
    });

    const base = contaDeTeste({ email: "base@exemplo.test" });
    await gravar(base);
    await expect(gravar(contaDeTeste({ contaId: base.contaId }))).rejects.toBeInstanceOf(ConflitoDeUnicidade);
    await expect(gravar(contaDeTeste({ email: "base@exemplo.test" }))).rejects.toBeInstanceOf(ConflitoDeUnicidade);

    await gravar(contaDeTeste({ idExterno: "user_portal_1", estado: "ATIVA" }));
    await expect(gravar(contaDeTeste({ idExterno: "user_portal_1", estado: "ATIVA" }))).rejects.toBeInstanceOf(
      ConflitoDeUnicidade,
    );
    // Sem identidade vinculada (nulo) não há unicidade: duas contas CONVIDADAS convivem.
    await gravar(contaDeTeste());
    await gravar(contaDeTeste());
  });

  it("repositorio_contas_portal_prisma_vincula_so_convidada_sem_identidade", async () => {
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const repo = new RepositorioContasPortalPrisma(prisma);
    const convidada = contaDeTeste();
    await uow.executar(async (tx) => {
      await repo.salvar(tx, convidada);
      return ok(null);
    });
    const vinculada = { ...convidada, idExterno: "user_portal_9", estado: "ATIVA" as const };
    const primeira = await uow.executar(async (tx) => ok(await repo.vincular(tx, vinculada)));
    expect(primeira).toEqual({ ok: true, valor: true });
    // Segunda vinculação: a conta já não é CONVIDADA sem identidade, então nada muda.
    const segunda = await uow.executar(async (tx) => ok(await repo.vincular(tx, { ...vinculada, idExterno: "outro" })));
    expect(segunda).toEqual({ ok: true, valor: false });
    expect(await repo.buscarPorIdExterno("user_portal_9")).toMatchObject({ estado: "ATIVA" });
  });

  it("banco_recusa_email_fora_de_minusculas_e_ativa_sem_identidade", async () => {
    await expect(
      prisma.contaPortal.create({
        data: {
          id: novoId(),
          contaId: novoId(),
          email: "Caixa@Exemplo.test",
          estado: "CONVIDADA",
          criadoEm: INICIO,
          atualizadoEm: INICIO,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.contaPortal.create({
        data: {
          id: novoId(),
          contaId: novoId(),
          email: "ativa@exemplo.test",
          estado: "ATIVA",
          idExterno: null,
          criadoEm: INICIO,
          atualizadoEm: INICIO,
        },
      }),
    ).rejects.toThrow();
  });
});
