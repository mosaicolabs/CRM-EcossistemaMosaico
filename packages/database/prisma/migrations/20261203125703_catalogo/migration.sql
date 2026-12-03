-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "catalogo";

-- CreateEnum
CREATE TYPE "catalogo"."TipoConta" AS ENUM ('INTERNA', 'PARCEIRO');

-- CreateEnum
CREATE TYPE "catalogo"."JornadaCatalogo" AS ENUM ('AFILIADO', 'EMPRESA', 'COMPRADOR_PARCEIRO');

-- CreateEnum
CREATE TYPE "catalogo"."AquisicaoOferta" AS ENUM ('ATIVA', 'PASSIVA');

-- CreateEnum
CREATE TYPE "catalogo"."EstadoChaveFormulario" AS ENUM ('INATIVA', 'ATIVA');

-- CreateTable
CREATE TABLE "catalogo"."conta" (
    "id" UUID NOT NULL,
    "tipo" "catalogo"."TipoConta" NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "nivelPortal" VARCHAR(20),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "conta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo"."oferta" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "jornada" "catalogo"."JornadaCatalogo" NOT NULL,
    "aquisicao" "catalogo"."AquisicaoOferta",
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "oferta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo"."campanha" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "campanha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo"."nicho" (
    "id" UUID NOT NULL,
    "campanhaId" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "nicho_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo"."chave_formulario" (
    "id" UUID NOT NULL,
    "valor" VARCHAR(64) NOT NULL,
    "rotulo" VARCHAR(120) NOT NULL,
    "jornada" "catalogo"."JornadaCatalogo" NOT NULL,
    "contaId" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "campanhaId" UUID,
    "nichoId" UUID,
    "filaId" UUID,
    "estado" "catalogo"."EstadoChaveFormulario" NOT NULL,
    "ativadaEm" TIMESTAMPTZ(3),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chave_formulario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogo"."landing" (
    "id" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "campanhaId" UUID,
    "nichoId" UUID,
    "chaveId" UUID,
    "nome" VARCHAR(120) NOT NULL,
    "subdominio" VARCHAR(63),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "landing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "conta_nome_key" ON "catalogo"."conta"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "oferta_contaId_nome_key" ON "catalogo"."oferta"("contaId", "nome");

-- CreateIndex
CREATE INDEX "campanha_contaId_idx" ON "catalogo"."campanha"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "campanha_ofertaId_nome_key" ON "catalogo"."campanha"("ofertaId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "nicho_campanhaId_nome_key" ON "catalogo"."nicho"("campanhaId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "chave_formulario_valor_key" ON "catalogo"."chave_formulario"("valor");

-- CreateIndex
CREATE INDEX "chave_formulario_contaId_idx" ON "catalogo"."chave_formulario"("contaId");

-- CreateIndex
CREATE INDEX "chave_formulario_campanhaId_idx" ON "catalogo"."chave_formulario"("campanhaId");

-- CreateIndex
CREATE INDEX "chave_formulario_nichoId_idx" ON "catalogo"."chave_formulario"("nichoId");

-- CreateIndex
CREATE UNIQUE INDEX "chave_formulario_ofertaId_rotulo_key" ON "catalogo"."chave_formulario"("ofertaId", "rotulo");

-- CreateIndex
CREATE UNIQUE INDEX "landing_subdominio_key" ON "catalogo"."landing"("subdominio");

-- CreateIndex
CREATE INDEX "landing_campanhaId_idx" ON "catalogo"."landing"("campanhaId");

-- CreateIndex
CREATE INDEX "landing_nichoId_idx" ON "catalogo"."landing"("nichoId");

-- CreateIndex
CREATE INDEX "landing_chaveId_idx" ON "catalogo"."landing"("chaveId");

-- CreateIndex
CREATE UNIQUE INDEX "landing_contaId_nome_key" ON "catalogo"."landing"("contaId", "nome");

-- AddForeignKey
ALTER TABLE "catalogo"."oferta" ADD CONSTRAINT "oferta_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "catalogo"."conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."campanha" ADD CONSTRAINT "campanha_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "catalogo"."conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."campanha" ADD CONSTRAINT "campanha_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "catalogo"."oferta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."nicho" ADD CONSTRAINT "nicho_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "catalogo"."campanha"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_formulario_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "catalogo"."conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_formulario_ofertaId_fkey" FOREIGN KEY ("ofertaId") REFERENCES "catalogo"."oferta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_formulario_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "catalogo"."campanha"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_formulario_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "catalogo"."nicho"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."landing" ADD CONSTRAINT "landing_contaId_fkey" FOREIGN KEY ("contaId") REFERENCES "catalogo"."conta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."landing" ADD CONSTRAINT "landing_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "catalogo"."campanha"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."landing" ADD CONSTRAINT "landing_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "catalogo"."nicho"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogo"."landing" ADD CONSTRAINT "landing_chaveId_fkey" FOREIGN KEY ("chaveId") REFERENCES "catalogo"."chave_formulario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras que o domínio já garante, repetidas no banco para ninguém furá-las por fora.
-- Nível de portal só com os valores conhecidos, e a conta INTERNA nunca tem portal.
ALTER TABLE "catalogo"."conta" ADD CONSTRAINT "conta_nivel_portal_valido"
  CHECK ("nivelPortal" IS NULL OR "nivelPortal" IN ('1_AGREGADO', '2_LISTA', '3_STATUS'));
ALTER TABLE "catalogo"."conta" ADD CONSTRAINT "conta_interna_sem_portal"
  CHECK ("tipo" = 'PARCEIRO' OR "nivelPortal" IS NULL);

-- Aquisição (ATIVA/PASSIVA) só em oferta de serviço (EMPRESA).
ALTER TABLE "catalogo"."oferta" ADD CONSTRAINT "oferta_aquisicao_so_empresa"
  CHECK ("aquisicao" IS NULL OR "jornada" = 'EMPRESA');

-- Chave ATIVA sempre tem fila e data de ativação; nicho só com campanha.
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_ativa_tem_fila"
  CHECK ("estado" = 'INATIVA' OR ("filaId" IS NOT NULL AND "ativadaEm" IS NOT NULL));
ALTER TABLE "catalogo"."chave_formulario" ADD CONSTRAINT "chave_nicho_exige_campanha"
  CHECK ("nichoId" IS NULL OR "campanhaId" IS NOT NULL);
