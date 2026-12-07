-- Plano 004, Tarefa H (Empresas do portfólio). Migration ADITIVA: nenhuma coluna existente muda.
--
-- 1. `catalogo.conta.codigoFrente`: a frente da Renda Mosaico que a conta representa. Opcional e
--    único; quem preenche é o CEO em Configuração › Contas. Nenhum código é pré-preenchido aqui
--    (não há confirmação de que conta corresponde a qual frente; o seed não o faz).
ALTER TABLE "catalogo"."conta" ADD COLUMN "codigoFrente" VARCHAR(20);

ALTER TABLE "catalogo"."conta" ADD CONSTRAINT "conta_codigo_frente_valido"
  CHECK ("codigoFrente" IS NULL OR "codigoFrente" IN ('radio', 'canella', 'avenos', 'free', 'bravite'));

CREATE UNIQUE INDEX "conta_codigoFrente_key" ON "catalogo"."conta" ("codigoFrente");

-- 2. `painel.resumo_conta`: uma linha por conta, só agregados e nomes de catálogo (nunca nome,
--    telefone, e-mail ou texto livre de lead). Regra R6: é a única leitura entre schemas do painel.
--    "Abertos" = etapa de categoria NOVO ou EM_ANDAMENTO. "Afiliados interessados" = leads AFILIADO
--    cuja frente confirmada OU o sinal "Quero indicar" (interesse_produto) é o código da conta, em
--    qualquer etapa (a lista da aba Afiliados, em contatos/busca com `frente`, usa o mesmo critério).
CREATE VIEW "painel"."resumo_conta" AS
SELECT
  c."id"                       AS conta_id,
  c."nome"                     AS conta_nome,
  c."tipo"::text               AS tipo,
  c."codigoFrente"             AS codigo_frente,
  c."nivelPortal"              AS nivel_portal,
  COALESCE((
    SELECT array_agg(o."nome" ORDER BY o."nome") FROM "catalogo"."oferta" o WHERE o."contaId" = c."id"
  ), ARRAY[]::text[])          AS ofertas,
  COALESCE((
    SELECT array_agg(ca."nome" ORDER BY ca."nome") FROM "catalogo"."campanha" ca WHERE ca."contaId" = c."id"
  ), ARRAY[]::text[])          AS campanhas,
  (SELECT COUNT(*) FROM "catalogo"."chave_formulario" k
     WHERE k."contaId" = c."id" AND k."estado" = 'ATIVA')::int AS chaves_ativas,
  (SELECT COUNT(*) FROM "atendimento"."lead" l
     JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
     WHERE l."contaId" = c."id" AND l."jornada" = 'AFILIADO' AND e."categoriaBase" IN ('NOVO', 'EM_ANDAMENTO'))::int AS abertos_afiliado,
  (SELECT COUNT(*) FROM "atendimento"."lead" l
     JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
     WHERE l."contaId" = c."id" AND l."jornada" = 'EMPRESA' AND e."categoriaBase" IN ('NOVO', 'EM_ANDAMENTO'))::int AS abertos_empresa,
  (SELECT COUNT(*) FROM "atendimento"."lead" l
     JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
     WHERE l."contaId" = c."id" AND l."jornada" = 'COMPRADOR_PARCEIRO' AND e."categoriaBase" IN ('NOVO', 'EM_ANDAMENTO'))::int AS abertos_comprador,
  (CASE WHEN c."codigoFrente" IS NULL THEN 0 ELSE (
     SELECT COUNT(*) FROM "atendimento"."lead_afiliado" la
       JOIN "atendimento"."lead" l ON l."id" = la."leadId"
       WHERE l."jornada" = 'AFILIADO'
         AND (la."frente" = c."codigoFrente" OR la."interesseProduto" = c."codigoFrente")
   ) END)::int                 AS afiliados_interessados
FROM "catalogo"."conta" c;
