-- AlterTable
ALTER TABLE "atendimento"."lead" ADD COLUMN     "entregueEm" TIMESTAMPTZ(3),
ADD COLUMN     "entreguePorId" UUID;

-- CreateIndex
CREATE INDEX "lead_contaId_entregueEm_idx" ON "atendimento"."lead"("contaId", "entregueEm");

-- Entrega ao parceiro (plano 006, Tarefa B): "entregueEm" e "entreguePorId" andam juntos. Sem
-- lógica de entrega aqui: a Tarefa C grava os dois na mesma transação.
ALTER TABLE "atendimento"."lead" ADD CONSTRAINT "lead_entrega_completa_chk"
  CHECK (("entregueEm" IS NULL) = ("entreguePorId" IS NULL));
