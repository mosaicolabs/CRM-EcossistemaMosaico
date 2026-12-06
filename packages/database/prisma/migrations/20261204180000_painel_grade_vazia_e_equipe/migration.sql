-- Painel (Fase 1, T1.9), rodada 1 de correção.
-- 1. `painel.minutos_uteis` devolve NULL também com a grade vazia (`[]`): sem horário não há tempo
--    útil a medir (o lead vai para "Sem horário para medir", fora da mediana), em vez de 0 minuto.
-- 2. `painel.equipe` perde a coluna `tem_horario` (não usada). A grade é a da fila ATUAL do lead
--    (`lead.filaId`), que a redistribuição pode trocar.
-- Feriados contam como dia útil: não há calendário aprovado.

CREATE OR REPLACE FUNCTION "painel"."minutos_uteis"(p_inicio TIMESTAMPTZ, p_fim TIMESTAMPTZ, p_grade JSONB)
RETURNS NUMERIC
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN p_inicio IS NULL OR p_fim IS NULL OR p_grade IS NULL OR jsonb_typeof(p_grade) <> 'array'
         OR jsonb_array_length(p_grade) = 0 OR p_fim < p_inicio
      THEN NULL
    ELSE COALESCE((
      SELECT SUM(EXTRACT(EPOCH FROM (LEAST(p_fim, iv.fim_util) - GREATEST(p_inicio, iv.inicio_util)))) / 60.0
      FROM generate_series(
             (p_inicio AT TIME ZONE 'America/Sao_Paulo')::date,
             (p_fim AT TIME ZONE 'America/Sao_Paulo')::date,
             INTERVAL '1 day'
           ) AS d(dia)
      CROSS JOIN LATERAL jsonb_array_elements(p_grade) AS g(item)
      CROSS JOIN LATERAL (
        SELECT
          ((d.dia::date + make_interval(mins => (g.item->>'inicio')::int)) AT TIME ZONE 'America/Sao_Paulo') AS inicio_util,
          ((d.dia::date + make_interval(mins => (g.item->>'fim')::int)) AT TIME ZONE 'America/Sao_Paulo') AS fim_util
      ) AS iv
      WHERE (g.item->>'dia')::int = EXTRACT(DOW FROM d.dia)::int
        AND iv.fim_util > p_inicio
        AND iv.inicio_util < p_fim
    ), 0)
  END
$$;

-- Recriar a visão (DROP + CREATE): remover coluna de uma visão não se faz com CREATE OR REPLACE.
DROP VIEW "painel"."equipe";

CREATE VIEW "painel"."equipe" AS
SELECT
  l."id"                     AS lead_id,
  l."jornada"::text          AS jornada,
  l."contaId"                AS conta_id,
  l."campanhaId"             AS campanha_id,
  l."nichoId"                AS nicho_id,
  l."responsavelId"          AS responsavel_id,
  u."nome"                   AS responsavel_nome,
  e."categoriaBase"::text    AS categoria_base,
  l."criadoEm"               AS entrou_em,
  pc.primeiro_contato_em,
  "painel"."minutos_uteis"(l."criadoEm", pc.primeiro_contato_em, f."horario") AS minutos_uteis_primeiro_contato,
  ta."id"                    AS tarefa_aberta_id,
  ta."vencimento"            AS tarefa_aberta_vence_em
FROM "atendimento"."lead" l
JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
LEFT JOIN "atendimento"."fila" f ON f."id" = l."filaId"
LEFT JOIN "acesso"."usuario" u ON u."id" = l."responsavelId"
LEFT JOIN LATERAL (
  SELECT MIN(t."encerradaEm") AS primeiro_contato_em
  FROM "atendimento"."tarefa" t
  WHERE t."leadId" = l."id" AND t."estado" = 'CONCLUIDA'
) pc ON TRUE
LEFT JOIN LATERAL (
  SELECT t."id", t."vencimento"
  FROM "atendimento"."tarefa" t
  WHERE t."leadId" = l."id" AND t."estado" = 'ABERTA'
  ORDER BY t."vencimento", t."id"
  LIMIT 1
) ta ON TRUE;
