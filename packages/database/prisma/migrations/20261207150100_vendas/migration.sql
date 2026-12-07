-- Vendas (plano 006, Tarefa C): módulo `vendas`, mínimo. Venda só existe com registro explícito.
-- Aditiva: schema novo, tabela nova e a visão `painel.vendas_conta` (R6: o painel lê só visões).

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "vendas";

-- CreateEnum
CREATE TYPE "vendas"."OrigemVenda" AS ENUM ('PORTAL', 'GESTOR', 'CONTRATO_SERVICO', 'SISTEMA_COMERCIAL');

-- CreateEnum
CREATE TYPE "vendas"."EstadoVenda" AS ENUM ('REGISTRADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "vendas"."RegistradaPorTipo" AS ENUM ('CONTA_PORTAL', 'USUARIO');

-- CreateTable
CREATE TABLE "vendas"."venda" (
    "id" UUID NOT NULL,
    "origem" "vendas"."OrigemVenda" NOT NULL,
    "estado" "vendas"."EstadoVenda" NOT NULL,
    "leadId" UUID NOT NULL,
    "contaId" UUID NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "registradaPorTipo" "vendas"."RegistradaPorTipo" NOT NULL,
    "registradaPorId" UUID NOT NULL,
    "registradaEm" TIMESTAMPTZ(3) NOT NULL,
    "canceladaEm" TIMESTAMPTZ(3),
    "motivoCancelamento" VARCHAR(500),
    "leadAtivoId" UUID,

    CONSTRAINT "venda_pkey" PRIMARY KEY ("id")
);

-- Uma venda REGISTRADA por lead: `leadAtivoId` é único (nulos não colidem entre si).
-- CreateIndex
CREATE UNIQUE INDEX "venda_leadAtivoId_key" ON "vendas"."venda"("leadAtivoId");

-- CreateIndex
CREATE INDEX "venda_contaId_registradaEm_idx" ON "vendas"."venda"("contaId", "registradaEm");

-- Valor em centavos, sempre positivo (R$ 0,00 não é venda).
ALTER TABLE "vendas"."venda" ADD CONSTRAINT "venda_valor_positivo_chk" CHECK ("valorCentavos" > 0);

-- Estado e colunas andam juntos: REGISTRADA tem o lead ativo e não tem cancelamento; CANCELADA é o oposto.
ALTER TABLE "vendas"."venda" ADD CONSTRAINT "venda_estado_chk" CHECK (
  ("estado" = 'REGISTRADA') = ("leadAtivoId" IS NOT NULL)
  AND ("estado" = 'CANCELADA') = ("canceladaEm" IS NOT NULL)
);

-- O lead ativo, quando existe, é o próprio lead da venda.
ALTER TABLE "vendas"."venda" ADD CONSTRAINT "venda_lead_ativo_chk" CHECK ("leadAtivoId" IS NULL OR "leadAtivoId" = "leadId");

-- Painel: vendas da conta (só ids, origem, estado, valor e data; sem dado pessoal).
CREATE VIEW "painel"."vendas_conta" AS
SELECT
  v."id"            AS venda_id,
  v."contaId"       AS conta_id,
  v."origem"::text  AS origem,
  v."estado"::text  AS estado,
  v."valorCentavos" AS valor_centavos,
  v."registradaEm"  AS registrada_em
FROM "vendas"."venda" v;
