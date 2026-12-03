-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "acesso";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "auditoria";

-- CreateEnum
CREATE TYPE "acesso"."PerfilUsuario" AS ENUM ('CEO', 'GESTOR_PARCEIRO', 'GESTOR_AFILIADOS', 'ATENDENTE');

-- CreateEnum
CREATE TYPE "acesso"."EstadoUsuario" AS ENUM ('CONVIDADO', 'ATIVO', 'INATIVO');

-- CreateTable
CREATE TABLE "acesso"."usuario" (
    "id" UUID NOT NULL,
    "idExterno" TEXT,
    "email" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "perfil" "acesso"."PerfilUsuario" NOT NULL,
    "estado" "acesso"."EstadoUsuario" NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acesso"."usuario_conta" (
    "usuarioId" UUID NOT NULL,
    "contaId" UUID NOT NULL,

    CONSTRAINT "usuario_conta_pkey" PRIMARY KEY ("usuarioId","contaId")
);

-- CreateTable
CREATE TABLE "auditoria"."registro_auditoria" (
    "id" UUID NOT NULL,
    "atorId" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "alvoTipo" TEXT NOT NULL,
    "alvoId" UUID NOT NULL,
    "requestId" TEXT NOT NULL,
    "ocorridoEm" TIMESTAMPTZ(3) NOT NULL,
    "metadados" JSONB NOT NULL,

    CONSTRAINT "registro_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_idExterno_key" ON "acesso"."usuario"("idExterno");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "acesso"."usuario"("email");

-- CreateIndex
CREATE INDEX "registro_auditoria_alvoTipo_alvoId_idx" ON "auditoria"."registro_auditoria"("alvoTipo", "alvoId");

-- CreateIndex
CREATE INDEX "registro_auditoria_ocorridoEm_idx" ON "auditoria"."registro_auditoria"("ocorridoEm");

-- AddForeignKey
ALTER TABLE "acesso"."usuario_conta" ADD CONSTRAINT "usuario_conta_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "acesso"."usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- O e-mail é sempre gravado em minúsculas pelo domínio; a restrição impede furar essa regra.
ALTER TABLE "acesso"."usuario" ADD CONSTRAINT "usuario_email_minusculo" CHECK ("email" = lower("email"));
