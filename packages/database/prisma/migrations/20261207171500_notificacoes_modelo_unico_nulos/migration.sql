-- Plano 006, revisão final (item 4): o índice único de versão do modelo passa a tratar `nivel` nulo
-- como igual (NULLS NOT DISTINCT, PostgreSQL 17). Antes, dois modelos sem nível (todos os níveis)
-- com a mesma chave, canal e versão não colidiam. Só troca o índice; nenhuma linha muda.
DROP INDEX "notificacoes"."modelo_mensagem_chave_canal_nivel_versao_key";

CREATE UNIQUE INDEX "modelo_mensagem_chave_canal_nivel_versao_key" ON "notificacoes"."modelo_mensagem"("chave", "canal", "nivel", "versao") NULLS NOT DISTINCT;
