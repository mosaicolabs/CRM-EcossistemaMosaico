-- CreateEnum
CREATE TYPE "atendimento"."TipoMovimentoLead" AS ENUM ('ATRIBUICAO', 'REDISTRIBUICAO', 'ETAPA');

-- Atenção: o `prisma migrate dev` propõe derrubar "contato_lead_mesma_jornada_fkey" (FK composta
-- escrita à mão na migration da captação, que o schema do Prisma não expressa). Mantida: a linha
-- gerada foi retirada daqui. Toda migration nova precisa conferir isso.

-- CreateTable
CREATE TABLE "atendimento"."movimento_lead" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "tipo" "atendimento"."TipoMovimentoLead" NOT NULL,
    "ocorridoEm" TIMESTAMPTZ(3) NOT NULL,
    "atorId" UUID,
    "responsavelId" UUID,
    "responsavelAnteriorId" UUID,
    "filaId" UUID,
    "naReserva" BOOLEAN,
    "motivo" VARCHAR(40),
    "etapaAnteriorId" UUID,
    "etapaId" UUID,

    CONSTRAINT "movimento_lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."nota_lead" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "autorId" UUID NOT NULL,
    "texto" VARCHAR(2000) NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "nota_lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movimento_lead_leadId_ocorridoEm_idx" ON "atendimento"."movimento_lead"("leadId", "ocorridoEm");

-- CreateIndex
CREATE INDEX "nota_lead_leadId_criadoEm_idx" ON "atendimento"."nota_lead"("leadId", "criadoEm");

-- AddForeignKey
ALTER TABLE "atendimento"."movimento_lead" ADD CONSTRAINT "movimento_lead_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."nota_lead" ADD CONSTRAINT "nota_lead_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Nota não vazia (o domínio também confere).
ALTER TABLE "atendimento"."nota_lead" ADD CONSTRAINT "nota_lead_texto_nao_vazio" CHECK (length(btrim("texto")) > 0);

-- Movimento coerente com o tipo: ETAPA leva as duas etapas; atribuições levam o responsável ou a reserva.
ALTER TABLE "atendimento"."movimento_lead" ADD CONSTRAINT "movimento_lead_etapa_coerente"
  CHECK ("tipo" <> 'ETAPA' OR ("etapaId" IS NOT NULL AND "etapaAnteriorId" IS NOT NULL));
ALTER TABLE "atendimento"."movimento_lead" ADD CONSTRAINT "movimento_lead_redistribuicao_coerente"
  CHECK ("tipo" <> 'REDISTRIBUICAO' OR "responsavelId" IS NOT NULL);

-- "Minhas tarefas de hoje": tarefas ABERTAS por vencimento.
CREATE INDEX "tarefa_aberta_vencimento" ON "atendimento"."tarefa" ("vencimento") WHERE "estado" = 'ABERTA';
