-- CreateEnum
CREATE TYPE "atendimento"."TipoTarefa" AS ENUM ('PROXIMA_ACAO', 'ACOMPANHAMENTO');

-- CreateEnum
CREATE TYPE "atendimento"."EstadoTarefa" AS ENUM ('ABERTA', 'CONCLUIDA', 'CANCELADA');

-- AlterTable
ALTER TABLE "atendimento"."fila" ADD COLUMN     "autoRedistribuir" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "atendimento"."lead" ADD COLUMN     "filaId" UUID,
ADD COLUMN     "naReserva" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "atendimento"."rodizio_fila" (
    "filaId" UUID NOT NULL,
    "ultimoUsuarioId" UUID,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rodizio_fila_pkey" PRIMARY KEY ("filaId")
);

-- CreateTable
CREATE TABLE "atendimento"."tarefa" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "tipo" "atendimento"."TipoTarefa" NOT NULL,
    "descricao" VARCHAR(300) NOT NULL,
    "vencimento" TIMESTAMPTZ(3) NOT NULL,
    "estado" "atendimento"."EstadoTarefa" NOT NULL,
    "prazoEstouradoEm" TIMESTAMPTZ(3),
    "encerradaEm" TIMESTAMPTZ(3),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tarefa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tarefa_leadId_idx" ON "atendimento"."tarefa"("leadId");

-- CreateIndex
CREATE INDEX "lead_filaId_idx" ON "atendimento"."lead"("filaId");

-- AddForeignKey
ALTER TABLE "atendimento"."lead" ADD CONSTRAINT "lead_filaId_fkey" FOREIGN KEY ("filaId") REFERENCES "atendimento"."fila"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."rodizio_fila" ADD CONSTRAINT "rodizio_fila_filaId_fkey" FOREIGN KEY ("filaId") REFERENCES "atendimento"."fila"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."tarefa" ADD CONSTRAINT "tarefa_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras do domínio repetidas no banco (escritas à mão; o Prisma não gera CHECK nem índice parcial).
-- Todo lead tem no máximo uma tarefa ABERTA (plano mestre: exatamente uma enquanto aberto).
CREATE UNIQUE INDEX "tarefa_uma_aberta_por_lead" ON "atendimento"."tarefa"("leadId") WHERE "estado" = 'ABERTA';
-- O verificador de prazo lê só as abertas ainda não alertadas, por vencimento.
CREATE INDEX "tarefa_vencimento_sem_alerta" ON "atendimento"."tarefa"("vencimento")
  WHERE "estado" = 'ABERTA' AND "prazoEstouradoEm" IS NULL;
-- Tarefa aberta não tem encerramento; encerrada tem.
ALTER TABLE "atendimento"."tarefa" ADD CONSTRAINT "tarefa_encerramento_coerente"
  CHECK (("estado" = 'ABERTA') = ("encerradaEm" IS NULL));
ALTER TABLE "atendimento"."tarefa" ADD CONSTRAINT "tarefa_descricao_preenchida" CHECK (length(btrim("descricao")) > 0);
-- A fila reserva não tem redistribuição automática (ela não tem carteira de rodízio própria).
ALTER TABLE "atendimento"."fila" ADD CONSTRAINT "fila_reserva_sem_auto_redistribuicao"
  CHECK (NOT ("reserva" AND "autoRedistribuir"));
