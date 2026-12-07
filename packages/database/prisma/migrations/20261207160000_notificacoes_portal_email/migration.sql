-- CreateEnum
CREATE TYPE "notificacoes"."TipoAvisoPortal" AS ENUM ('LEAD_NOVO', 'LEAD_ENTREGUE');

-- CreateEnum
CREATE TYPE "notificacoes"."EstadoEnvioEmail" AS ENUM ('PENDENTE', 'ENVIADO');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "notificacoes"."CanalAviso" ADD VALUE 'PORTAL';
ALTER TYPE "notificacoes"."CanalAviso" ADD VALUE 'EMAIL';

-- CreateTable
CREATE TABLE "notificacoes"."aviso_portal" (
    "id" UUID NOT NULL,
    "contaPortalId" UUID NOT NULL,
    "tipo" "notificacoes"."TipoAvisoPortal" NOT NULL,
    "leadId" UUID NOT NULL,
    "eventoId" UUID NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "lidoEm" TIMESTAMPTZ(3),

    CONSTRAINT "aviso_portal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacoes"."modelo_mensagem" (
    "id" UUID NOT NULL,
    "chave" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "canal" "notificacoes"."CanalAviso" NOT NULL,
    "nivel" TEXT,
    "assunto" TEXT NOT NULL,
    "corpo" TEXT NOT NULL,
    "revisadoPelaMarcaEm" TIMESTAMPTZ(3),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "modelo_mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacoes"."envio_email" (
    "id" UUID NOT NULL,
    "eventoId" UUID NOT NULL,
    "contaPortalId" UUID NOT NULL,
    "modeloId" UUID NOT NULL,
    "estado" "notificacoes"."EstadoEnvioEmail" NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "enviadoEm" TIMESTAMPTZ(3),

    CONSTRAINT "envio_email_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "aviso_portal_contaPortalId_criadoEm_id_idx" ON "notificacoes"."aviso_portal"("contaPortalId", "criadoEm" DESC, "id");

-- CreateIndex
CREATE UNIQUE INDEX "aviso_portal_eventoId_contaPortalId_key" ON "notificacoes"."aviso_portal"("eventoId", "contaPortalId");

-- CreateIndex
CREATE UNIQUE INDEX "modelo_mensagem_chave_canal_nivel_versao_key" ON "notificacoes"."modelo_mensagem"("chave", "canal", "nivel", "versao");

-- CreateIndex
CREATE UNIQUE INDEX "envio_email_eventoId_contaPortalId_key" ON "notificacoes"."envio_email"("eventoId", "contaPortalId");
