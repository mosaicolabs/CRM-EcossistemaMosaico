-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "captacao";

-- CreateEnum
CREATE TYPE "atendimento"."TipoHistoricoLead" AS ENUM ('RECEBIDO', 'REENVIO');

-- AlterTable
ALTER TABLE "atendimento"."lead_afiliado" ADD COLUMN     "cidade" VARCHAR(80),
ADD COLUMN     "comoConheceu" VARCHAR(20),
ADD COLUMN     "frente" VARCHAR(20),
ADD COLUMN     "indicacao" VARCHAR(120),
ADD COLUMN     "interesseEm" TIMESTAMPTZ(3),
ADD COLUMN     "interesseOrigem" VARCHAR(20),
ADD COLUMN     "interesseProduto" VARCHAR(20),
ADD COLUMN     "nome" VARCHAR(120),
ADD COLUMN     "pagamento" VARCHAR(20),
ADD COLUMN     "segmentos" VARCHAR(20)[],
ADD COLUMN     "uf" VARCHAR(2),
ADD COLUMN     "vendas" VARCHAR(20);

-- AlterTable
ALTER TABLE "atendimento"."lead_comprador" ADD COLUMN     "nome" VARCHAR(120),
ADD COLUMN     "respostas" JSONB;

-- AlterTable
ALTER TABLE "atendimento"."lead_empresa" ADD COLUMN     "empresa" VARCHAR(160),
ADD COLUMN     "nome" VARCHAR(120),
ADD COLUMN     "objetivo" VARCHAR(2000),
ADD COLUMN     "servico" VARCHAR(40);

-- CreateTable
CREATE TABLE "atendimento"."contato_lead" (
    "leadId" UUID NOT NULL,
    "jornada" "atendimento"."JornadaAtendimento" NOT NULL,
    "contaId" UUID NOT NULL,
    "telefone" VARCHAR(20),
    "email" VARCHAR(160),

    CONSTRAINT "contato_lead_pkey" PRIMARY KEY ("leadId")
);

-- CreateTable
CREATE TABLE "atendimento"."historico_lead" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "tipo" "atendimento"."TipoHistoricoLead" NOT NULL,
    "referenciaId" UUID NOT NULL,
    "ocorridoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "historico_lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."possivel_mesmo_contato" (
    "leadId" UUID NOT NULL,
    "outroLeadId" UUID NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "possivel_mesmo_contato_pkey" PRIMARY KEY ("leadId","outroLeadId")
);

-- CreateTable
CREATE TABLE "captacao"."recibo" (
    "id" UUID NOT NULL,
    "protocolo" VARCHAR(20) NOT NULL,
    "leadId" UUID NOT NULL,
    "novoLead" BOOLEAN NOT NULL,
    "chaveId" UUID NOT NULL,
    "jornada" VARCHAR(20) NOT NULL,
    "contaId" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "aceiteVersao" VARCHAR(40) NOT NULL,
    "dados" JSONB NOT NULL,
    "requestId" VARCHAR(80) NOT NULL,
    "recebidoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "recibo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "captacao"."idempotencia" (
    "chave" UUID NOT NULL,
    "hash" CHAR(64) NOT NULL,
    "reciboId" UUID NOT NULL,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idempotencia_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "captacao"."atribuicao" (
    "reciboId" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "origem" VARCHAR(80),
    "utmSource" VARCHAR(200),
    "utmMedium" VARCHAR(200),
    "utmCampaign" VARCHAR(200),
    "utmContent" VARCHAR(200),
    "utmTerm" VARCHAR(200),
    "fbclid" VARCHAR(500),
    "gclid" VARCHAR(500),
    "landingId" UUID,

    CONSTRAINT "atribuicao_pkey" PRIMARY KEY ("reciboId")
);

-- CreateTable
CREATE TABLE "captacao"."limite_envio" (
    "chave" CHAR(64) NOT NULL,
    "total" INTEGER NOT NULL,
    "expiraEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "limite_envio_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "contato_lead_jornada_contaId_telefone_idx" ON "atendimento"."contato_lead"("jornada", "contaId", "telefone");

-- CreateIndex
CREATE INDEX "contato_lead_jornada_contaId_email_idx" ON "atendimento"."contato_lead"("jornada", "contaId", "email");

-- CreateIndex
CREATE INDEX "contato_lead_telefone_idx" ON "atendimento"."contato_lead"("telefone");

-- CreateIndex
CREATE INDEX "contato_lead_email_idx" ON "atendimento"."contato_lead"("email");

-- CreateIndex
CREATE INDEX "historico_lead_leadId_ocorridoEm_idx" ON "atendimento"."historico_lead"("leadId", "ocorridoEm");

-- CreateIndex
CREATE INDEX "possivel_mesmo_contato_outroLeadId_idx" ON "atendimento"."possivel_mesmo_contato"("outroLeadId");

-- CreateIndex
CREATE UNIQUE INDEX "recibo_protocolo_key" ON "captacao"."recibo"("protocolo");

-- CreateIndex
CREATE INDEX "recibo_leadId_idx" ON "captacao"."recibo"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "idempotencia_reciboId_key" ON "captacao"."idempotencia"("reciboId");

-- CreateIndex
CREATE INDEX "atribuicao_leadId_idx" ON "captacao"."atribuicao"("leadId");

-- CreateIndex
CREATE INDEX "limite_envio_expiraEm_idx" ON "captacao"."limite_envio"("expiraEm");

-- AddForeignKey
ALTER TABLE "atendimento"."contato_lead" ADD CONSTRAINT "contato_lead_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."historico_lead" ADD CONSTRAINT "historico_lead_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."possivel_mesmo_contato" ADD CONSTRAINT "possivel_mesmo_contato_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."possivel_mesmo_contato" ADD CONSTRAINT "possivel_mesmo_contato_outroLeadId_fkey" FOREIGN KEY ("outroLeadId") REFERENCES "atendimento"."lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captacao"."idempotencia" ADD CONSTRAINT "idempotencia_reciboId_fkey" FOREIGN KEY ("reciboId") REFERENCES "captacao"."recibo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captacao"."atribuicao" ADD CONSTRAINT "atribuicao_reciboId_fkey" FOREIGN KEY ("reciboId") REFERENCES "captacao"."recibo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Regras repetidas no banco (defesa em profundidade).
-- Contato: ao menos telefone ou e-mail; telefone só dígitos; e-mail já normalizado (minúsculas).
ALTER TABLE "atendimento"."contato_lead"
  ADD CONSTRAINT "contato_lead_ao_menos_um" CHECK ("telefone" IS NOT NULL OR "email" IS NOT NULL),
  ADD CONSTRAINT "contato_lead_telefone_digitos" CHECK ("telefone" IS NULL OR "telefone" ~ '^[0-9]{10,15}$'),
  ADD CONSTRAINT "contato_lead_email_minusculo" CHECK ("email" IS NULL OR "email" = lower(btrim("email")));
-- O contato copia jornada e conta do lead (a deduplicação filtra por elas).
ALTER TABLE "atendimento"."contato_lead"
  ADD CONSTRAINT "contato_lead_mesma_jornada_fkey" FOREIGN KEY ("leadId", "jornada")
  REFERENCES "atendimento"."lead"("id", "jornada") ON DELETE CASCADE;
-- Aviso entre registros distintos.
ALTER TABLE "atendimento"."possivel_mesmo_contato"
  ADD CONSTRAINT "possivel_mesmo_contato_distintos" CHECK ("leadId" <> "outroLeadId");
-- Recibo: jornada conhecida.
ALTER TABLE "captacao"."recibo"
  ADD CONSTRAINT "recibo_jornada_valida" CHECK ("jornada" IN ('AFILIADO', 'EMPRESA', 'COMPRADOR_PARCEIRO'));
ALTER TABLE "captacao"."limite_envio"
  ADD CONSTRAINT "limite_envio_total_positivo" CHECK ("total" > 0);
