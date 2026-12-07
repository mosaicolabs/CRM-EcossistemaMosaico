-- CreateEnum
CREATE TYPE "acesso"."EstadoContaPortal" AS ENUM ('CONVIDADA', 'ATIVA', 'BLOQUEADA');

-- CreateTable
CREATE TABLE "acesso"."conta_portal" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "idExterno" TEXT,
    "estado" "acesso"."EstadoContaPortal" NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "conta_portal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "conta_portal_contaId_key" ON "acesso"."conta_portal"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "conta_portal_email_key" ON "acesso"."conta_portal"("email");

-- CreateIndex
CREATE UNIQUE INDEX "conta_portal_idExterno_key" ON "acesso"."conta_portal"("idExterno");
