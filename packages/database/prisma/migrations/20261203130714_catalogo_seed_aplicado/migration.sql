-- CreateTable
CREATE TABLE "catalogo"."seed_aplicado" (
    "versao" INTEGER NOT NULL,
    "aplicadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seed_aplicado_pkey" PRIMARY KEY ("versao")
);
