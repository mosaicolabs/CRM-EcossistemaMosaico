-- A FK composta "contato_lead_mesma_jornada_fkey" (leadId, jornada) → lead(id, jornada), criada à
-- mão na migration da captação, passa a ser modelada no schema.prisma (com o mesmo nome). Assim o
-- `prisma migrate dev` deixa de propor derrubá-la. A FK simples (leadId) gerada antes fica
-- redundante: a composta já garante a existência do lead e a mesma jornada.

-- DropForeignKey
ALTER TABLE "atendimento"."contato_lead" DROP CONSTRAINT "contato_lead_leadId_fkey";

-- CreateIndex (exigido pelo Prisma para a relação 1:1 composta; "leadId" já é a chave primária)
CREATE UNIQUE INDEX "contato_lead_leadId_jornada_key" ON "atendimento"."contato_lead"("leadId", "jornada");
