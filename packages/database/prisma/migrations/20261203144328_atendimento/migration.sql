-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "atendimento";

-- CreateEnum
CREATE TYPE "atendimento"."JornadaAtendimento" AS ENUM ('AFILIADO', 'EMPRESA', 'COMPRADOR_PARCEIRO');

-- CreateEnum
CREATE TYPE "atendimento"."EstadoFila" AS ENUM ('INATIVA', 'ATIVA');

-- CreateTable
CREATE TABLE "atendimento"."fila" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "reserva" BOOLEAN NOT NULL DEFAULT false,
    "jornada" "atendimento"."JornadaAtendimento",
    "horario" JSONB,
    "prazoPrimeiroContatoMin" INTEGER,
    "estado" "atendimento"."EstadoFila" NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fila_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."fila_conta" (
    "filaId" UUID NOT NULL,
    "contaId" UUID NOT NULL,

    CONSTRAINT "fila_conta_pkey" PRIMARY KEY ("filaId","contaId")
);

-- CreateTable
CREATE TABLE "atendimento"."fila_membro" (
    "filaId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "desde" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fila_membro_pkey" PRIMARY KEY ("filaId","usuarioId")
);

-- CreateTable
CREATE TABLE "atendimento"."atendente" (
    "usuarioId" UUID NOT NULL,
    "disponivel" BOOLEAN NOT NULL DEFAULT false,
    "horarioTrabalho" JSONB,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "atendente_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "atendimento"."seed_aplicado" (
    "versao" INTEGER NOT NULL,
    "aplicadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seed_aplicado_pkey" PRIMARY KEY ("versao")
);

-- CreateIndex
CREATE UNIQUE INDEX "fila_nome_key" ON "atendimento"."fila"("nome");

-- CreateIndex
CREATE INDEX "fila_conta_contaId_idx" ON "atendimento"."fila_conta"("contaId");

-- CreateIndex
CREATE INDEX "fila_membro_usuarioId_idx" ON "atendimento"."fila_membro"("usuarioId");

-- AddForeignKey
ALTER TABLE "atendimento"."fila_conta" ADD CONSTRAINT "fila_conta_filaId_fkey" FOREIGN KEY ("filaId") REFERENCES "atendimento"."fila"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."fila_membro" ADD CONSTRAINT "fila_membro_filaId_fkey" FOREIGN KEY ("filaId") REFERENCES "atendimento"."fila"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras do domínio repetidas no banco (escritas à mão; o Prisma não gera CHECK nem índice parcial).
-- A reserva é única, sem jornada; toda outra fila tem jornada.
CREATE UNIQUE INDEX "fila_reserva_unica" ON "atendimento"."fila"("reserva") WHERE "reserva";
ALTER TABLE "atendimento"."fila" ADD CONSTRAINT "fila_jornada_conforme_reserva"
  CHECK (("reserva" AND "jornada" IS NULL) OR (NOT "reserva" AND "jornada" IS NOT NULL));
-- Prazo de primeiro contato: minutos úteis, de 1 a uma semana (sem valor de fábrica, D4).
ALTER TABLE "atendimento"."fila" ADD CONSTRAINT "fila_prazo_valido"
  CHECK ("prazoPrimeiroContatoMin" IS NULL OR "prazoPrimeiroContatoMin" BETWEEN 1 AND 10080);
-- Horário é uma grade (lista JSON) não vazia quando existe.
ALTER TABLE "atendimento"."fila" ADD CONSTRAINT "fila_horario_lista"
  CHECK ("horario" IS NULL OR (jsonb_typeof("horario") = 'array' AND jsonb_array_length("horario") > 0));
ALTER TABLE "atendimento"."atendente" ADD CONSTRAINT "atendente_horario_lista"
  CHECK ("horarioTrabalho" IS NULL OR (jsonb_typeof("horarioTrabalho") = 'array' AND jsonb_array_length("horarioTrabalho") > 0));
-- D4: a fila só fica ATIVA com horário e prazo configurados.
ALTER TABLE "atendimento"."fila" ADD CONSTRAINT "fila_ativa_configurada"
  CHECK ("estado" = 'INATIVA' OR ("horario" IS NOT NULL AND "prazoPrimeiroContatoMin" IS NOT NULL));
