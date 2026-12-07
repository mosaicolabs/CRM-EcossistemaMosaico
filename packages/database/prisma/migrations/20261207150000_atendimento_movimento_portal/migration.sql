-- Plano 006, Tarefa C: o movimento do lead aceita a CONTA do parceiro (movimento pelo portal) e a
-- correção do gestor, com o motivo. Aditiva: colunas novas, nenhuma existente muda.

-- AlterTable
ALTER TABLE "atendimento"."movimento_lead" ADD COLUMN "atorContaPortalId" UUID,
ADD COLUMN "correcaoGestor" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "motivoCorrecao" VARCHAR(500);

-- Quem moveu é ou um usuário interno (`atorId`), ou a conta do portal (`atorContaPortalId`), nunca os dois.
ALTER TABLE "atendimento"."movimento_lead" ADD CONSTRAINT "movimento_lead_ator_unico_chk"
  CHECK ("atorId" IS NULL OR "atorContaPortalId" IS NULL);

-- O motivo da correção existe se e só se a correção do gestor está marcada.
ALTER TABLE "atendimento"."movimento_lead" ADD CONSTRAINT "movimento_lead_correcao_motivo_chk"
  CHECK ("correcaoGestor" = ("motivoCorrecao" IS NOT NULL));
