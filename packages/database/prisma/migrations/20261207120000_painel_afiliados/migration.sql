-- Plano 005, Fase 2, Tarefa G (painel de afiliados). Migration ADITIVA: só cria a visão `painel.afiliados`.
-- Regra R6: é uma das visões do schema `painel`; o módulo `painel` lê só ela para afiliados.
-- Uma linha por lead AFILIADO, sem nome, contato, anotação, motivo ou observação:
--   - `recebido_em`: quando a captação recebeu o lead (criadoEm);
--   - `estado_avaliacao`: estado atual da avaliação, ou NULL enquanto a ficha não a abriu;
--   - `primeira_decisao_em`: a primeira decisão APROVAR ou RECUSAR (reabrir não a muda), ou NULL;
--   - `morno`: o sinal de interesse ("Quero indicar") está gravado.
CREATE VIEW "painel"."afiliados" AS
SELECT
  l."id"                       AS lead_id,
  l."criadoEm"                 AS recebido_em,
  a."estado"::text             AS estado_avaliacao,
  pd.em                        AS primeira_decisao_em,
  (la."interesseEm" IS NOT NULL) AS morno
FROM "atendimento"."lead" l
JOIN "atendimento"."lead_afiliado" la ON la."leadId" = l."id"
LEFT JOIN "afiliados"."avaliacao" a ON a."leadId" = l."id"
LEFT JOIN LATERAL (
  SELECT d."decididaEm" AS em
  FROM "afiliados"."decisao" d
  WHERE d."avaliacaoId" = a."id" AND d."tipo" IN ('APROVAR', 'RECUSAR')
  ORDER BY d."sequencia"
  LIMIT 1
) pd ON TRUE
WHERE l."jornada" = 'AFILIADO';
