# Imagem de DESENVOLVIMENTO (api, worker e crm): só o Node 24 e o pnpm. O código não entra na
# imagem: é montado do disco pelo compose.yaml, e as dependências ficam em volumes nomeados.
# A imagem de produção (build, usuário não-root, sistema de arquivos só leitura) fica para o
# plano da VPS.
FROM node:24-alpine

# O pnpm vem pelo Corepack, na versão exata do `packageManager` da raiz.
# CI=true: o pnpm não faz perguntas interativas (ex.: recriar node_modules).
# Store do pnpm em /pnpm-store, um volume compartilhado entre os serviços.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    CI=true \
    npm_config_store_dir=/pnpm-store
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate

WORKDIR /app
