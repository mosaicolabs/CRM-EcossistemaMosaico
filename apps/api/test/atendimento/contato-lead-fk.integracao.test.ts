import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

/**
 * Regressão (Tarefa G, correção 1): a FK composta (leadId, jornada) do contato é a garantia, no banco,
 * de que o contato nunca aponta para um lead de outra jornada. Ela é modelada no schema.prisma; se
 * alguma migration a derrubar (como o `migrate dev` propunha antes), este teste falha.
 */
describe("atendimento.contato_lead (FK da jornada)", () => {
  it("contato_lead_tem_fk_composta_para_lead_na_mesma_jornada", async () => {
    const fks = await prisma.$queryRaw<{ conname: string; definicao: string }[]>`
      SELECT conname, pg_get_constraintdef(oid) AS definicao
        FROM pg_constraint
       WHERE conrelid = 'atendimento.contato_lead'::regclass AND contype = 'f'`;
    const composta = fks.find((f) => f.conname === "contato_lead_mesma_jornada_fkey");
    expect(composta?.definicao).toBe(
      'FOREIGN KEY ("leadId", jornada) REFERENCES atendimento.lead(id, jornada) ON DELETE CASCADE',
    );
  });
});
