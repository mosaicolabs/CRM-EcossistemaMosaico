#!/bin/sh
# Início dos containers de desenvolvimento. Uso: iniciar.sh api|worker|crm|portal
# Instala só as dependências do serviço (filtro do pnpm) nos volumes de node_modules dele,
# com o lockfile congelado. Na API, gera o cliente Prisma, aplica as migrations e roda os seeds
# do catálogo e do atendimento (uma vez por versão) antes de subir.
set -eu

papel="${1:?informe api, worker, crm ou portal}"

case "$papel" in
  api | worker) pacote="@mosaico-crm/api" ;;
  crm) pacote="@mosaico-crm/crm" ;;
  portal) pacote="@mosaico-crm/portal" ;;
  *) echo "papel desconhecido: $papel" >&2; exit 64 ;;
esac

echo "[$papel] instalando dependências (lockfile congelado)"
pnpm install --frozen-lockfile --filter "${pacote}..."

case "$papel" in
  api)
    echo "[api] gerando o cliente Prisma e aplicando as migrations"
    pnpm --filter @mosaico-crm/database generate
    pnpm --filter @mosaico-crm/database migrate:deploy
    # Seed do catálogo (Tarefa B): aplicado uma vez por versão (marca catalogo.seed_aplicado);
    # depois disso não recria item renomeado ou removido pelo CEO. Uma falha do seed não impede
    # a API de subir: o motivo fica no log.
    pnpm --filter @mosaico-crm/api semear-catalogo \
      || echo "[api] o seed do catálogo falhou; a API sobe mesmo assim (veja a mensagem acima)" >&2
    # Seed do atendimento (Tarefa C): a fila reserva do CEO, uma vez por versão
    # (atendimento.seed_aplicado); sem CEO ativo, espera a próxima subida. Em desenvolvimento usa
    # horário e prazo EXEMPLO FICTÍCIO (D4). Uma falha não impede a API de subir.
    pnpm --filter @mosaico-crm/api semear-atendimento \
      || echo "[api] o seed do atendimento falhou; a API sobe mesmo assim (veja a mensagem acima)" >&2
    # Seed dos critérios de afiliados (Fase 2, Tarefa A): só EXEMPLO FICTÍCIO desligados, fora de produção.
    pnpm --filter @mosaico-crm/api semear-criterios \
      || echo "[api] o seed dos critérios falhou; a API sobe mesmo assim (veja a mensagem acima)" >&2
    # Seed dos modelos de e-mail ao parceiro (plano 006, Tarefa D): versão 1 com [PENDENTE], uma vez por
    # chave; nunca cria versão nova sozinho. Uma falha não impede a API de subir.
    pnpm --filter @mosaico-crm/api semear-modelos \
      || echo "[api] o seed dos modelos de e-mail falhou; a API sobe mesmo assim (veja a mensagem acima)" >&2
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
  portal)
    # Mesmo critério do crm: a porta 5281 fica em vite.config (strictPort) e o compose publica só em 127.0.0.1.
    exec pnpm --filter @mosaico-crm/portal exec vite --host 0.0.0.0
    ;;
esac
