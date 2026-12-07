-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "afiliados";

-- CreateEnum
CREATE TYPE "afiliados"."EstadoAvaliacao" AS ENUM ('EM_AVALIACAO', 'COMPLEMENTO_PEDIDO', 'APROVADO_AGUARDANDO_LIBERACAO', 'LIBERADO', 'RECUSADO');

-- CreateEnum
CREATE TYPE "afiliados"."ValorMarcacao" AS ENUM ('ATENDE', 'NAO_ATENDE', 'NAO_SE_APLICA');

-- CreateTable
CREATE TABLE "afiliados"."avaliacao" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "estado" "afiliados"."EstadoAvaliacao" NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."transicao_avaliacao" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "de" "afiliados"."EstadoAvaliacao",
    "para" "afiliados"."EstadoAvaliacao" NOT NULL,
    "atorId" UUID NOT NULL,
    "ocorridoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "transicao_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."criterio" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "descricao" VARCHAR(500),
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "criterio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."marcacao_criterio" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "criterioId" UUID NOT NULL,
    "valor" "afiliados"."ValorMarcacao" NOT NULL,
    "observacao" VARCHAR(500),
    "atorId" UUID NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "marcacao_criterio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "avaliacao_leadId_key" ON "afiliados"."avaliacao"("leadId");

-- CreateIndex
CREATE INDEX "avaliacao_estado_idx" ON "afiliados"."avaliacao"("estado");

-- CreateIndex
CREATE INDEX "transicao_avaliacao_avaliacaoId_ocorridoEm_idx" ON "afiliados"."transicao_avaliacao"("avaliacaoId", "ocorridoEm");

-- CreateIndex
CREATE INDEX "criterio_ativo_ordem_idx" ON "afiliados"."criterio"("ativo", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "marcacao_criterio_avaliacaoId_criterioId_key" ON "afiliados"."marcacao_criterio"("avaliacaoId", "criterioId");

-- AddForeignKey
ALTER TABLE "afiliados"."transicao_avaliacao" ADD CONSTRAINT "transicao_avaliacao_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliados"."marcacao_criterio" ADD CONSTRAINT "marcacao_criterio_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliados"."marcacao_criterio" ADD CONSTRAINT "marcacao_criterio_criterioId_fkey" FOREIGN KEY ("criterioId") REFERENCES "afiliados"."criterio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
