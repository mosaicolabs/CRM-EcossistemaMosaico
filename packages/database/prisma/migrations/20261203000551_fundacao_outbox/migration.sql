-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "infra";

-- CreateEnum
CREATE TYPE "infra"."EstadoOutbox" AS ENUM ('PENDENTE', 'PROCESSANDO', 'PROCESSADO', 'FALHOU');

-- CreateTable
CREATE TABLE "infra"."outbox_evento" (
    "id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "dados" JSONB NOT NULL,
    "ocorridoEm" TIMESTAMPTZ(3) NOT NULL,
    "estado" "infra"."EstadoOutbox" NOT NULL DEFAULT 'PENDENTE',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "proximaTentativaEm" TIMESTAMPTZ(3) NOT NULL,
    "travadoAte" TIMESTAMPTZ(3),
    "ultimoErro" VARCHAR(300),
    "processadoEm" TIMESTAMPTZ(3),

    CONSTRAINT "outbox_evento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_evento_estado_proximaTentativaEm_idx" ON "infra"."outbox_evento"("estado", "proximaTentativaEm");
