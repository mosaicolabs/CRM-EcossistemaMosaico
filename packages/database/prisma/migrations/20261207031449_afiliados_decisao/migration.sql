-- CreateEnum
CREATE TYPE "afiliados"."TipoDecisao" AS ENUM ('APROVAR', 'RECUSAR', 'PEDIR_COMPLEMENTO', 'REABRIR');

-- AlterEnum
ALTER TYPE "notificacoes"."TipoAviso" ADD VALUE 'AFILIADO_APROVADO';

-- CreateTable
CREATE TABLE "afiliados"."entrevista" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "realizadaEm" TIMESTAMPTZ(3) NOT NULL,
    "entrevistadorId" UUID NOT NULL,
    "anotacoes" VARCHAR(4000) NOT NULL,
    "registradaEm" TIMESTAMPTZ(3) NOT NULL,
    "sequencia" SERIAL NOT NULL,

    CONSTRAINT "entrevista_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."decisao" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "tipo" "afiliados"."TipoDecisao" NOT NULL,
    "motivo" VARCHAR(1000),
    "atorId" UUID NOT NULL,
    "decididaEm" TIMESTAMPTZ(3) NOT NULL,
    "sequencia" SERIAL NOT NULL,

    CONSTRAINT "decisao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."direcionamento" (
    "id" UUID NOT NULL,
    "decisaoId" UUID NOT NULL,
    "contaId" UUID NOT NULL,

    CONSTRAINT "direcionamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "entrevista_avaliacaoId_sequencia_idx" ON "afiliados"."entrevista"("avaliacaoId", "sequencia");

-- CreateIndex
CREATE INDEX "decisao_avaliacaoId_sequencia_idx" ON "afiliados"."decisao"("avaliacaoId", "sequencia");

-- CreateIndex
CREATE INDEX "direcionamento_contaId_idx" ON "afiliados"."direcionamento"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "direcionamento_decisaoId_contaId_key" ON "afiliados"."direcionamento"("decisaoId", "contaId");

-- AddForeignKey
ALTER TABLE "afiliados"."entrevista" ADD CONSTRAINT "entrevista_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliados"."decisao" ADD CONSTRAINT "decisao_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliados"."direcionamento" ADD CONSTRAINT "direcionamento_decisaoId_fkey" FOREIGN KEY ("decisaoId") REFERENCES "afiliados"."decisao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
