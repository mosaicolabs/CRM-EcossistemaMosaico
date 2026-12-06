-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "notificacoes";

-- CreateEnum
CREATE TYPE "notificacoes"."CanalAviso" AS ENUM ('CRM');

-- CreateEnum
CREATE TYPE "notificacoes"."TipoAviso" AS ENUM ('LEAD_ATRIBUIDO', 'PRAZO_ESTOURADO', 'LEAD_NA_RESERVA', 'LEAD_REENVIADO');

-- CreateTable
CREATE TABLE "notificacoes"."aviso" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "canal" "notificacoes"."CanalAviso" NOT NULL DEFAULT 'CRM',
    "tipo" "notificacoes"."TipoAviso" NOT NULL,
    "leadId" UUID NOT NULL,
    "eventoId" UUID NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "lidoEm" TIMESTAMPTZ(3),

    CONSTRAINT "aviso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "aviso_usuarioId_criadoEm_id_idx" ON "notificacoes"."aviso"("usuarioId", "criadoEm" DESC, "id");

-- CreateIndex
CREATE UNIQUE INDEX "aviso_eventoId_usuarioId_key" ON "notificacoes"."aviso"("eventoId", "usuarioId");

