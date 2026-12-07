-- CreateTable
CREATE TABLE "afiliados"."liberacao" (
    "id" UUID NOT NULL,
    "avaliacaoId" UUID NOT NULL,
    "confirmadaPor" UUID NOT NULL,
    "confirmadaEm" TIMESTAMPTZ(3) NOT NULL,
    "observacao" VARCHAR(1000),

    CONSTRAINT "liberacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "liberacao_avaliacaoId_key" ON "afiliados"."liberacao"("avaliacaoId");

-- AddForeignKey
ALTER TABLE "afiliados"."liberacao" ADD CONSTRAINT "liberacao_avaliacaoId_fkey" FOREIGN KEY ("avaliacaoId") REFERENCES "afiliados"."avaliacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
