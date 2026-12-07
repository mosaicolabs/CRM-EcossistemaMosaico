-- DropIndex
DROP INDEX "afiliados"."nota_avaliacao_avaliacaoId_calculadaEm_idx";

-- AlterTable
ALTER TABLE "afiliados"."nota_avaliacao" ADD COLUMN     "sequencia" SERIAL NOT NULL;

-- CreateIndex
CREATE INDEX "nota_avaliacao_avaliacaoId_sequencia_idx" ON "afiliados"."nota_avaliacao"("avaliacaoId", "sequencia");
