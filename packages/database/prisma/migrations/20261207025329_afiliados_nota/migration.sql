-- CreateTable
CREATE TABLE "afiliados"."regra_nota" (
    "id" UUID NOT NULL,
    "versao" INTEGER NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT false,
    "pesos" JSONB NOT NULL,
    "bonusMorno" INTEGER NOT NULL,
    "criadaEm" TIMESTAMPTZ(3) NOT NULL,
    "criadaPor" UUID NOT NULL,

    CONSTRAINT "regra_nota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afiliados"."nota_avaliacao" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "regraId" UUID NOT NULL,
    "regraVersao" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "parcelas" JSONB NOT NULL,
    "calculadaEm" TIMESTAMPTZ(3) NOT NULL,
    "atorId" UUID NOT NULL,

    CONSTRAINT "nota_avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "regra_nota_versao_key" ON "afiliados"."regra_nota"("versao");

-- CreateIndex
CREATE UNIQUE INDEX "regra_nota_uma_ativa" ON "afiliados"."regra_nota"("ativa") WHERE "ativa";

-- CreateIndex
CREATE INDEX "nota_avaliacao_avaliacaoId_calculadaEm_idx" ON "afiliados"."nota_avaliacao"("avaliacaoId", "calculadaEm");

-- AddForeignKey
ALTER TABLE "afiliados"."nota_avaliacao" ADD CONSTRAINT "nota_avaliacao_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliados"."nota_avaliacao" ADD CONSTRAINT "nota_avaliacao_regraId_fkey" FOREIGN KEY ("regraId") REFERENCES "afiliados"."regra_nota"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
