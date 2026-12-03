#!/bin/sh
# Início dos containers de desenvolvimento. Uso: iniciar.sh api|worker|crm
# Instala só as dependências do serviço (filtro do pnpm) nos volumes de node_modules dele,
# com o lockfile congelado. Na API, gera o cliente Prisma, aplica as migrations e roda o seed
# idempotente do catálogo antes de subir.
set -eu

papel="${1:?informe api, worker ou crm}"

case "$papel" in
  api | worker) pacote="@mosaico-crm/api" ;;
  crm) pacote="@mosaico-crm/crm" ;;
  *) echo "papel desconhecido: $papel" >&2; exit 64 ;;
esac

echo "[$papel] instalando dependências (lockfile congelado)"
pnpm install --frozen-lockfile --filter "${pacote}..."

case "$papel" in
  api)
    echo "[api] gerando o cliente Prisma e aplicando as migrations"
    pnpm --filter @mosaico-crm/database generate
    pnpm --filter @mosaico-crm/database migrate:deploy
    # Seed idempotente do catálogo (Tarefa B): não duplica nada se já existir.
    pnpm --filter @mosaico-crm/api semear-catalogo
    # tsx watch: recarrega o processo ao salvar um arquivo importado pela API.
    exec pnpm --filter @mosaico-crm/api dev
    ;;
  worker)
    # O cliente Prisma já foi gerado pela API (o worker só sobe com a API saudável).
    exec pnpm --filter @mosaico-crm/api worker:dev
    ;;
  crm)
    # Dentro do container o Vite precisa escutar em 0.0.0.0; o compose publica só em 127.0.0.1.
    exec pnpm --filter @mosaico-crm/crm exec vite --host 0.0.0.0
    ;;
esac
