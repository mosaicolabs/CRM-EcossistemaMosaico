-- Painel do portal (plano 006, Tarefa B): visão nova no schema `painel`.
-- Regra R6: a visão é a ÚNICA leitura do catálogo permitida ao `painel`, e o código do módulo só lê
-- `painel.*`. Sem dado pessoal: só ids, nome da landing e subdomínio (o endereço é público).
-- Aditiva: nenhuma tabela existente muda. O `painel.funil` (Tarefa T1.9) já serve o funil do portal.

-- Landings de cada conta. Não há campo de estado na landing: "ativa" é toda landing cadastrada da
-- conta (a Fase 5 acrescenta o que for preciso). `acessos` não existe aqui: vem na Fase 5.
CREATE VIEW "painel"."landings_conta" AS
SELECT
  l."id"         AS landing_id,
  l."contaId"    AS conta_id,
  l."nome"       AS nome,
  l."subdominio" AS subdominio
FROM "catalogo"."landing" l;
