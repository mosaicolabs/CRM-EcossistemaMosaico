-- CreateEnum
CREATE TYPE "atendimento"."CategoriaBaseEtapa" AS ENUM ('NOVO', 'EM_ANDAMENTO', 'GANHO', 'PERDIDO');

-- CreateEnum
CREATE TYPE "atendimento"."EscopoFunil" AS ENUM ('PADRAO', 'CONTA', 'CAMPANHA');

-- CreateTable
CREATE TABLE "atendimento"."funil" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "escopo" "atendimento"."EscopoFunil" NOT NULL,
    "contaId" UUID,
    "campanhaId" UUID,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "funil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."etapa" (
    "id" UUID NOT NULL,
    "funilId" UUID NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "categoriaBase" "atendimento"."CategoriaBaseEtapa" NOT NULL,
    "ordem" INTEGER NOT NULL,
    "exemploFicticio" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "etapa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."lead" (
    "id" UUID NOT NULL,
    "jornada" "atendimento"."JornadaAtendimento" NOT NULL,
    "contaId" UUID NOT NULL,
    "ofertaId" UUID NOT NULL,
    "campanhaId" UUID,
    "nichoId" UUID,
    "funilId" UUID NOT NULL,
    "etapaId" UUID NOT NULL,
    "responsavelId" UUID,
    "motivoPerda" VARCHAR(500),
    "criadoEm" TIMESTAMPTZ(3) NOT NULL,
    "atualizadoEm" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimento"."lead_afiliado" (
    "leadId" UUID NOT NULL,
    "jornada" "atendimento"."JornadaAtendimento" NOT NULL DEFAULT 'AFILIADO',

    CONSTRAINT "lead_afiliado_pkey" PRIMARY KEY ("leadId")
);

-- CreateTable
CREATE TABLE "atendimento"."lead_empresa" (
    "leadId" UUID NOT NULL,
    "jornada" "atendimento"."JornadaAtendimento" NOT NULL DEFAULT 'EMPRESA',

    CONSTRAINT "lead_empresa_pkey" PRIMARY KEY ("leadId")
);

-- CreateTable
CREATE TABLE "atendimento"."lead_comprador" (
    "leadId" UUID NOT NULL,
    "jornada" "atendimento"."JornadaAtendimento" NOT NULL DEFAULT 'COMPRADOR_PARCEIRO',

    CONSTRAINT "lead_comprador_pkey" PRIMARY KEY ("leadId")
);

-- CreateIndex
CREATE INDEX "etapa_funilId_ordem_idx" ON "atendimento"."etapa"("funilId", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "etapa_id_funilId_key" ON "atendimento"."etapa"("id", "funilId");

-- CreateIndex
CREATE UNIQUE INDEX "etapa_funilId_nome_key" ON "atendimento"."etapa"("funilId", "nome");

-- CreateIndex
CREATE INDEX "lead_funilId_etapaId_idx" ON "atendimento"."lead"("funilId", "etapaId");

-- CreateIndex
CREATE INDEX "lead_etapaId_idx" ON "atendimento"."lead"("etapaId");

-- CreateIndex
CREATE INDEX "lead_contaId_idx" ON "atendimento"."lead"("contaId");

-- CreateIndex
CREATE INDEX "lead_responsavelId_idx" ON "atendimento"."lead"("responsavelId");

-- CreateIndex
CREATE UNIQUE INDEX "lead_id_jornada_key" ON "atendimento"."lead"("id", "jornada");

-- CreateIndex
CREATE UNIQUE INDEX "lead_afiliado_leadId_jornada_key" ON "atendimento"."lead_afiliado"("leadId", "jornada");

-- CreateIndex
CREATE UNIQUE INDEX "lead_empresa_leadId_jornada_key" ON "atendimento"."lead_empresa"("leadId", "jornada");

-- CreateIndex
CREATE UNIQUE INDEX "lead_comprador_leadId_jornada_key" ON "atendimento"."lead_comprador"("leadId", "jornada");

-- AddForeignKey
ALTER TABLE "atendimento"."etapa" ADD CONSTRAINT "etapa_funilId_fkey" FOREIGN KEY ("funilId") REFERENCES "atendimento"."funil"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."lead" ADD CONSTRAINT "lead_funilId_fkey" FOREIGN KEY ("funilId") REFERENCES "atendimento"."funil"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."lead" ADD CONSTRAINT "lead_etapaId_funilId_fkey" FOREIGN KEY ("etapaId", "funilId") REFERENCES "atendimento"."etapa"("id", "funilId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."lead_afiliado" ADD CONSTRAINT "lead_afiliado_leadId_jornada_fkey" FOREIGN KEY ("leadId", "jornada") REFERENCES "atendimento"."lead"("id", "jornada") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."lead_empresa" ADD CONSTRAINT "lead_empresa_leadId_jornada_fkey" FOREIGN KEY ("leadId", "jornada") REFERENCES "atendimento"."lead"("id", "jornada") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimento"."lead_comprador" ADD CONSTRAINT "lead_comprador_leadId_jornada_fkey" FOREIGN KEY ("leadId", "jornada") REFERENCES "atendimento"."lead"("id", "jornada") ON DELETE CASCADE ON UPDATE CASCADE;

-- Regras do domínio repetidas no banco (escritas à mão; o Prisma não gera CHECK nem índice parcial).
-- Escopo do funil: PADRAO sem conta nem campanha; CONTA só com conta; CAMPANHA com campanha e a conta dela.
ALTER TABLE "atendimento"."funil" ADD CONSTRAINT "funil_escopo_coerente" CHECK (
  ("escopo" = 'PADRAO' AND "contaId" IS NULL AND "campanhaId" IS NULL)
  OR ("escopo" = 'CONTA' AND "contaId" IS NOT NULL AND "campanhaId" IS NULL)
  OR ("escopo" = 'CAMPANHA' AND "contaId" IS NOT NULL AND "campanhaId" IS NOT NULL)
);
-- Um funil padrão; um funil próprio por conta e um por campanha.
CREATE UNIQUE INDEX "funil_padrao_unico" ON "atendimento"."funil"("escopo") WHERE "escopo" = 'PADRAO';
CREATE UNIQUE INDEX "funil_conta_unico" ON "atendimento"."funil"("contaId") WHERE "escopo" = 'CONTA';
CREATE UNIQUE INDEX "funil_campanha_unico" ON "atendimento"."funil"("campanhaId") WHERE "escopo" = 'CAMPANHA';
-- Nomes não vazios e ordem dentro do limite do domínio.
ALTER TABLE "atendimento"."funil" ADD CONSTRAINT "funil_nome_preenchido" CHECK (length(btrim("nome")) > 0);
ALTER TABLE "atendimento"."etapa" ADD CONSTRAINT "etapa_nome_preenchido" CHECK (length(btrim("nome")) > 0);
ALTER TABLE "atendimento"."etapa" ADD CONSTRAINT "etapa_ordem_valida" CHECK ("ordem" BETWEEN 0 AND 1000);
-- Motivo de perda, quando existe, não é vazio.
ALTER TABLE "atendimento"."lead" ADD CONSTRAINT "lead_motivo_perda_preenchido"
  CHECK ("motivoPerda" IS NULL OR length(btrim("motivoPerda")) > 0);
-- Cada tabela de jornada só aceita a própria jornada (a FK composta liga ao lead da mesma jornada).
ALTER TABLE "atendimento"."lead_afiliado" ADD CONSTRAINT "lead_afiliado_jornada" CHECK ("jornada" = 'AFILIADO');
ALTER TABLE "atendimento"."lead_empresa" ADD CONSTRAINT "lead_empresa_jornada" CHECK ("jornada" = 'EMPRESA');
ALTER TABLE "atendimento"."lead_comprador" ADD CONSTRAINT "lead_comprador_jornada" CHECK ("jornada" = 'COMPRADOR_PARCEIRO');
