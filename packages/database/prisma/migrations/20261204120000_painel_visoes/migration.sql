-- Painel (Fase 1, T1.9): visões de leitura no schema `painel`.
-- Regra R6: estas visões são a ÚNICA leitura entre schemas permitida. O código do módulo `painel`
-- lê só `painel.*`; nunca `atendimento.*`, `catalogo.*` ou `acesso.*` direto.
-- Sem dado pessoal do lead: só ids, enums, datas e nomes de conta, campanha, nicho e da equipe.
-- O schema `painel` não está em `schema.prisma` (o Prisma o ignora): só estas visões e a função.

CREATE SCHEMA IF NOT EXISTS "painel";

-- Minutos ÚTEIS entre dois instantes numa grade semanal [{dia, inicio, fim}] (minutos locais,
-- dia 0 = domingo), no fuso America/Sao_Paulo. Mesma convenção do `horario.ts` do atendimento
-- (`fim` excluído, 1440 = meia-noite seguinte). Sem feriados (não há calendário aprovado).
-- NULL quando falta algum instante ou a grade, ou quando `p_fim` é anterior a `p_inicio`.
CREATE FUNCTION "painel"."minutos_uteis"(p_inicio TIMESTAMPTZ, p_fim TIMESTAMPTZ, p_grade JSONB)
RETURNS NUMERIC
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN p_inicio IS NULL OR p_fim IS NULL OR p_grade IS NULL OR jsonb_typeof(p_grade) <> 'array' OR p_fim < p_inicio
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

-- painel.funil: um lead por linha, com a categoria base da etapa atual (os nomes das etapas não
-- importam: funis diferentes somam pela categoria) e as dimensões do funil.
CREATE VIEW "painel"."funil" AS
SELECT
  l."id"                     AS lead_id,
  l."jornada"::text          AS jornada,
  l."contaId"                AS conta_id,
  c."nome"                   AS conta_nome,
  l."campanhaId"             AS campanha_id,
  ca."nome"                  AS campanha_nome,
  l."nichoId"                AS nicho_id,
  n."nome"                   AS nicho_nome,
  e."categoriaBase"::text    AS categoria_base,
  l."criadoEm"               AS entrou_em
FROM "atendimento"."lead" l
JOIN "atendimento"."etapa" e ON e."id" = l."etapaId"
LEFT JOIN "catalogo"."conta" c ON c."id" = l."contaId"
LEFT JOIN "catalogo"."campanha" ca ON ca."id" = l."campanhaId"
LEFT JOIN "catalogo"."nicho" n ON n."id" = l."nichoId";

-- painel.equipe: um lead por linha, com o responsável, o primeiro contato (a primeira tarefa
-- CONCLUÍDA do lead), o tempo até ele em minutos úteis na grade da fila de origem e a próxima
-- ação aberta (no máximo uma por lead). Contagens de tarefas usam o id da tarefa (DISTINCT),
-- nunca eventos: o `PrazoEstourado` pode sair de novo na redistribuição manual.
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
  (f."horario" IS NOT NULL)  AS tem_horario,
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
