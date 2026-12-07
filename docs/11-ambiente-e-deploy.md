# 11 — Ambiente e deploy

Como o sistema roda em desenvolvimento e vai rodar em homologação e produção. **O desenvolvimento local está implementado (Fase 0, 03/12/2026, e Fase 1, 04/12/2026, tudo no Docker); homologação, produção e o CI no GitHub são PLANEJADOS** ([ADR-001](adr-001-stack.md)): nada foi provisionado nem publicado. **Toda ação externa** (criar conta, projeto, banco, túnel, DNS, deploy) **só acontece com autorização expressa na conversa**, uma de cada vez.

## Ambientes

| Ambiente | Banco | Onde roda | Dados | Estado |
| --- | --- | --- | --- | --- |
| **Desenvolvimento e teste** | PostgreSQL local no Docker | Máquina do desenvolvedor | Só de teste (`[PENDENTE]` e `EXEMPLO FICTÍCIO`); adaptadores de teste para os serviços externos; Clerk na instância de desenvolvimento | Implementado (Fases 0 e 1) |
| **Homologação** | Neon, projeto/branch próprio, credenciais próprias | VPS + Cloudflare (como produção) ou `[PENDENTE: plano da Fase 0/1]` | Só de teste; site apontando para a API de homologação (T1.10) | Planejado |
| **Produção** | Neon, separado de homologação, com restauração a um ponto no tempo | VPS Hostinger + Cloudflare | Reais, só depois do aceite LGPD | Planejado; passo separado de cada fase |

Credenciais distintas por ambiente (DEFINIDO). Nunca usar o banco ou as credenciais do Sistema Comercial nem de outro produto.

## Desenvolvimento local (Fase 0; tudo no Docker desde a Fase 1, Tarefa A, 03/12/2026)

### Portas e nomes

| Peça | Endereço | Observação |
| --- | --- | --- |
| Projeto Docker Compose | `crm-operacao-mosaico` | Um projeto por produto (regra do workspace); `compose.yaml` na raiz |
| PostgreSQL 17 (`postgres:17-alpine`), serviço `db` | `127.0.0.1:55432` → 5432 no container | Volume `crm_pg`, healthcheck `pg_isready`. Bancos `crm_dev` e `crm_teste`, criados por `docker/postgres/init/01-bancos.sql` só na **primeira** inicialização do volume |
| API (Express), serviço `api` | `127.0.0.1:3333` → 3333 | Depende do `db` saudável; instala as dependências, gera o cliente Prisma, aplica as migrations (`migrate deploy`) e roda os seeds do catálogo (`semear-catalogo`) e do atendimento (`semear-atendimento`: a fila reserva do CEO; sem CEO ativo, espera a próxima subida; no Docker de desenvolvimento usa horário e prazo EXEMPLO FICTÍCIO), cada um aplicado uma vez por versão e sem impedir a subida se falhar, antes de subir com `tsx watch`. Dependência nova no `apps/api` exige `docker compose restart api worker` (o `iniciar.sh` instala no volume de cada serviço). Healthcheck em `GET /api/crm/v1/saude`. Na rede `mosaico-local` com o apelido `crm-api` |
| Worker (outbox + fila pg-boss), serviço `worker` | sem porta | Segundo ponto de entrada de `apps/api` (desvio D4), com `tsx watch`. Sobe depois da API saudável. Healthcheck pelo arquivo de batimento (`CRM_WORKER_ARQUIVO_VIVO`), tocado a cada rodada boa do outbox **com o pg-boss em operação** (desde a Tarefa E). Se o pg-boss não iniciar, o worker registra "falha ao iniciar a fila" (só nome e código do PostgreSQL) e sai; o `tsx watch` continua vivo, o batimento para e o container fica `unhealthy`: corrija a causa e rode `docker compose restart worker` |
| CRM (Vite), serviço `crm` | `127.0.0.1:5280` → 5280 | `strictPort`. Dentro do container o Vite escuta em `0.0.0.0` (`--host` no comando); fora do Docker continua em `127.0.0.1` |
| Portal do parceiro (Vite), serviço `portal` | `127.0.0.1:5281` → 5281 | `strictPort`, mesmo critério do `crm`. Sem `env_file`: lê só as `VITE_PORTAL_*` do `.env` montado. Volumes próprios `crm_nm_portal*`. Healthcheck em `GET /`. Cabeçalhos `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY` e `X-Robots-Tag: noindex` vêm do servidor (`vite.config.ts`); em produção, o mesmo cabeçalho sai de `public/_headers` no Cloudflare Pages (`frame-ancestors` não vale dentro de `<meta>`). Sem as chaves do Clerk do portal, o serviço sobe saudável e a tela mostra a configuração ausente |
| Rede `mosaico-local` | — | Criada por este Compose (não é `external`). O Site-Mosaico entra nela pelo override `compose.crm.yaml` do plan-007 do site e chama a API em `http://crm-api:3333`. Sem o override, cada projeto sobe sozinho |

**Portas publicadas só em `127.0.0.1`.** Dentro dos containers, a API (`CRM_API_HOST=0.0.0.0`, definido no `compose.yaml`) e o Vite escutam em todas as interfaces, porque o Docker encaminha a porta publicada pela interface do container; a exposição na máquina continua limitada ao loopback. Fora do Docker, os padrões do código seguem em `127.0.0.1`. As portas evitam as já usadas na máquina (5173, 5180–5182, 5190, 4173 e 9010, a do MCP do BrowserOS neo) e a 5432.

### Docker de desenvolvimento (Fase 1, Tarefa A)

- **Imagem:** `docker/dev/Dockerfile`, `node:24-alpine` com o pnpm 10.33.2 pelo Corepack. Só ferramentas: o código é **montado do disco** (`.:/app`) e não entra na imagem. Roda como root dentro do container (só desenvolvimento; a imagem de produção, com usuário não-root, é do plano da VPS).
- **Dependências:** cada serviço tem os próprios volumes nomeados de `node_modules` (`api_nm_*`, `worker_nm_*`, `crm_nm_*`), um por pasta `node_modules` do monorepo que ele usa. Assim os binários Linux do container (esbuild, Prisma, Vite) não se misturam com os do macOS do host, e o `node_modules` do host não é tocado. O store do pnpm fica no volume `pnpm_store`, compartilhado. O início (`docker/dev/iniciar.sh`) roda `pnpm install --frozen-lockfile --filter <pacote>...` a cada subida: depois de mudar o lockfile, basta reiniciar o serviço.
- **Ambiente:** `api` e `worker` leem o `.env` da raiz pelo `env_file`; o que muda no container fica em `environment:` do `compose.yaml`: `NODE_ENV=development`, `CRM_API_HOST=0.0.0.0` e a `DATABASE_URL` montada por interpolação, `postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@db:5432/crm_dev` (o host do banco na rede do Compose é `db`, não `127.0.0.1:55432`). **Uma senha com caracteres especiais (`@`, `:`, `/`, `#`, `%`...) precisa estar codificada para URL no `.env`.** O serviço `crm` não recebe `env_file`: o Vite lê só as `VITE_*` do `.env` montado.
- **Recarga:** `tsx watch` na API e no worker, Vite no CRM. Editar um arquivo reinicia o processo dentro do container, sem reiniciar o container.
- **Comandos:**

| Ação | Comando |
| --- | --- |
| Subir tudo (constrói a imagem e espera os healthchecks) | `pnpm dev:up` |
| Parar e remover os containers e a rede (os volumes ficam) | `pnpm dev:down` |
| Acompanhar os logs | `pnpm dev:logs` (ou `docker compose logs -f api`) |
| Estado | `docker compose ps` |
| Só o banco (testes no host) | `pnpm db:up` / `pnpm db:down` |

A primeira subida instala as dependências dentro dos volumes e pode levar alguns minutos (o `start_period` dos healthchecks é de 5 min). Apagar os volumes de `node_modules` força uma instalação limpa; o volume `crm_pg` guarda os dados e **só se apaga com autorização**.

### Fila de tarefas (pg-boss)

- Adaptador `FilaDeTarefasPgBoss` (`apps/api/src/infra/fila/`) da porta `FilaDeTarefas` do kernel: tarefa única (`publicar`, com atraso e chave única) e periódica (`agendarPeriodica`, cron de 5 campos no fuso `America/Sao_Paulo`).
- Schema próprio **`infra_fila`**, criado e migrado pelo próprio pg-boss no `iniciar()`; fora do `schemas` do Prisma, então o `migrate` não o toca nem o vê como divergência.
- Só o **worker** inicia o pg-boss. Com mais de um worker, o pg-boss coordena o cron e usa `SKIP LOCKED`: cada ocorrência e cada tarefa executam uma vez.
- As filas usam a política `exclusive` do pg-boss: no máximo uma tarefa por chave esperando ou em execução. Tarefas sem `chaveUnica` recebem uma chave aleatória; os jobs do cron chegam sem chave, então uma tarefa periódica não roda sobreposta a si mesma.
- Os dados das tarefas são JSON com ids e valores simples, nunca dados pessoais; o log de falhas do pg-boss registra só o nome e o código do erro.
- **Tarefas periódicas registradas (worker):** `atendimento.prazos.verificar`, cron `* * * * *` (fuso `America/Sao_Paulo`), desde a Tarefa E (T1.5). Roda `Prazos.verificar(agora)`: emite `PrazoEstourado` uma vez por tarefa vencida (marca `prazoEstouradoEm`) e, se a fila tiver a redistribuição automática ligada (desligada por padrão), passa o lead ao próximo disponível da carteira. Conferir: `SELECT name, cron FROM infra_fila.schedule;` no `crm_dev`.
- **Tarefa periódica da captação (worker):** `captacao.limites.limpar`, cron `*/10 * * * *`. Apaga os baldes de `captacao.limite_envio` vencidos há mais de uma janela de envios (`CRM_PUBLICO_JANELA_MS`), por tempo e não por contagem.
- **Worker `unhealthy` sem motivo aparente:** veja `pnpm dev:logs` (procure "falha ao iniciar a fila" ou "falha interna da fila"), corrija e rode `docker compose restart worker`.

### Observações da Fase 1 (fechamento, 04/12/2026)

- **Estado conferido em 04/12/2026:** `docker compose ps` com `db`, `api`, `worker` e `crm` saudáveis; `pnpm turbo run lint typecheck test build` e `pnpm audit --audit-level high` rodados no host contra o `db` do Compose (resultado em `../progress.md`).
- **Atualizou o branch ou o lockfile?** `docker compose restart api worker crm`: o `iniciar.sh` reinstala as dependências nos volumes (foi o caso do `react-router`, `@tanstack/react-table` e `recharts`). Migration nova: depois do `migrate:dev` no host, `docker compose restart api`.
- **WebSocket de tempo real:** o CRM em `127.0.0.1:5280` abre `ws://127.0.0.1:3333/api/crm/v1/tempo-real`; a origem precisa estar em `CRM_ORIGENS_PERMITIDAS`, e o build do CRM inclui a origem `ws(s)://` da API no `connect-src` da CSP. Não há variável nova para o canal. **Limite de validação:** o BrowserOS neo não abre WebSocket para `127.0.0.1`, então a entrega em tempo real no navegador não foi validada ([pendencias.md](pendencias.md) §11).
- **Variáveis da porta pública no `.env.example`:** `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE` e `CRM_PUBLICO_JANELA_MS` estão na tabela abaixo, mas o usuário ainda precisa acrescentar os nomes ao `.env.example` (arquivo bloqueado para agentes). **PENDENTE.** Acrescentar também `CRM_LIMITE_SEGREDO` (só o nome, sem valor; ação do usuário). Em produção o valor é obrigatório (a API recusa subir sem ele).
- **Seeds:** o catálogo (6 chaves de EMPRESA e 1 de AFILIADO, todas inativas até haver fila com responsável) e o atendimento (funil padrão com etapas EXEMPLO FICTÍCIO e fila reserva do CEO) rodam ao subir a `api`. Em produção o horário e o prazo de teste **não** são criados.
- **Anti-robô:** a API em `NODE_ENV=production` **não sobe** com o adaptador de teste; a captação real espera o Turnstile (plano de infraestrutura).
- **Fora do escopo da Fase 1, continua planejado:** imagem de produção (Dockerfile multi-stage, sem `tsx`), VPS, Neon, Cloudflare, Sentry e Resend.

### Passo a passo

1. **Node 24 e pnpm 10.33.2** (`.nvmrc` e `packageManager`; com Corepack, `corepack enable`).
2. **Instalar:** `pnpm install --frozen-lockfile`.
3. **`.env` na raiz:** o responsável copia o `.env.example` e preenche os valores. Agentes não leem nem escrevem segredos no `.env` (regra 7 do workspace). O mesmo `.env` serve à API, ao worker, ao Prisma, aos testes e ao Vite (este lê só as `VITE_*`).
4. **Subir tudo no Docker:** `pnpm dev:up`. Sobe `db`, `api` (aplica as migrations e os seeds do catálogo e do atendimento no `crm_dev` ao iniciar), `worker`, `crm` e `portal`, e espera os cinco ficarem saudáveis. Conferir com `docker compose ps` e `curl -s http://127.0.0.1:3333/api/crm/v1/saude` (`{"status":"ok"}`). `CRM_ORIGENS_PERMITIDAS` precisa incluir a origem do CRM (`http://127.0.0.1:5280`, e `http://localhost:5280` se for abrir por esse nome).
5. **Migration nova:** `pnpm --filter @mosaico-crm/database migrate:dev` no host (usa a `DATABASE_URL` do `.env`, `127.0.0.1:55432`); depois `docker compose restart api` para a API aplicar e recarregar.
6. **Primeiro CEO:** `pnpm --filter @mosaico-crm/api criar-primeiro-ceo --email "<e-mail>" --nome "<nome>"` no host. Cria o usuário como convidado; o convite ao Clerk sai pelo outbox quando o worker roda. A saída mostra só o id. Atenção: os argumentos ficam visíveis na lista de processos enquanto o comando roda.
7. **Fora do Docker (alternativa):** `pnpm db:up`, `pnpm turbo run generate`, `pnpm --filter @mosaico-crm/database migrate:deploy`, `pnpm --filter @mosaico-crm/api semear-catalogo`, `pnpm --filter @mosaico-crm/api semear-atendimento` e, cada um num terminal, `pnpm --filter @mosaico-crm/api dev`, `pnpm --filter @mosaico-crm/api worker` e `pnpm --filter @mosaico-crm/crm dev`. Não rode os dois jeitos ao mesmo tempo: as portas 3333 e 5280 são as mesmas.
8. **Verificar:** `pnpm turbo run lint typecheck test build` no host (só precisa do `db` de pé). Os testes de integração da API usam `DATABASE_URL_TESTE`, aplicam as migrations no banco de teste e truncam tabelas; por isso a URL é **recusada** se o nome do banco não terminar em `_teste`. Os testes da fila criam o schema `infra_fila` no `crm_teste` e apagam as filas que criam.

### Runtime da Fase 0

A API e o worker rodam com `tsx` (TypeScript direto), porque o kernel e os pacotes exportam `src/*.ts` sem build. O empacotamento para produção (imagem Docker com build) fica para o deploy da homologação. Sem `NODE_ENV`, o código assume `production` (o envelope de erro nunca leva stack trace); em desenvolvimento defina `NODE_ENV=development` no `.env`.

## Topologia remota (planejada)

```text
crm.mosaicovende.com.br ──► Cloudflare Pages (app crm)
portal.mosaicovende.com.br ─► Cloudflare Pages (app portal)
*.mosaicovende.com.br ──────► Cloudflare Worker (landing-edge) ─► R2 (HTML e mídia publicados)
API ([PENDENTE: hostname]) ─► Cloudflare (TLS, WAF, limites) ─► Cloudflare Tunnel ─► VPS Hostinger
                                                                                  ├─ container api
                                                                                  └─ container worker
                                                                                        │
                                                                                 Neon (PostgreSQL)
```

Registros específicos (`crm.`, `portal.`, o da API) têm precedência sobre o curinga `*.mosaicovende.com.br`. O domínio canônico `mosaicovende.com.br` é DEFINIDO no ecossistema; registro e DNS ativos não estão comprovados.

### VPS Hostinger com Docker

- API e worker em **containers separados** (DEFINIDO).
- **Rede:** Cloudflare Tunnel e firewall bloqueando toda entrada; nenhuma porta de entrada aberta.
- **SSH:** só por chave, sem senha e sem root; de preferência também atrás do túnel/Access.
- **Containers:** usuário não-root, sistema de arquivos só leitura onde der, healthcheck, sem inspector do Node em produção.
- **Atualizações:** de segurança automáticas no sistema operacional e rebuild periódico das imagens.
- Custo assumido: a Mosaico mantém a VPS (atualizações, monitoramento do host, reinício de containers).

### Neon

- Projetos/branches separados para homologação e produção.
- **Papéis separados:** a aplicação usa um papel sem permissão de DDL; as migrations rodam com outro papel, só no CI/deploy.
- Produção: restauração a um ponto no tempo; **teste de restauração documentado antes de ir para produção**.

### Cloudflare

- **Tunnel** (exposição da VPS), **Pages** (CRM e portal), **Worker + R2** (landings), **Turnstile** (anti-robô), **DNS curinga** (landings).
- CSP e `frame-ancestors 'none'` nos dois apps; CRM e portal `noindex`; landings `noindex` em homologação.

### Sentry

- Front e back, com scrubbing de dados pessoais e **Session Replay desligado**.
- Source maps enviados só ao Sentry, nunca publicados.

## Variáveis de ambiente

Só **nomes**, nunca valores, em qualquer documento.

### Em uso (Fase 0 e Fase 1, `.env.example`)

| Variável | Quem lê | Padrão no código | Segredo? |
| --- | --- | --- | --- |
| `DATABASE_URL` | api, worker, CLI, Prisma (`crm_dev`) | obrigatória no boot da API e do worker. No Docker, o `compose.yaml` sobrescreve com a URL interna (`db:5432`) | Sim |
| `DATABASE_URL_TESTE` | testes de integração da API | obrigatória nos testes; nome do banco termina em `_teste` | Sim |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | `compose.yaml` | obrigatórias para `pnpm db:up` | Sim |
| `CLERK_SECRET_KEY` | api, worker | obrigatória no boot | Sim |
| `CLERK_PUBLISHABLE_KEY` | nenhum código do repositório lê direto; fica no `.env.example` para o SDK `@clerk/express`, que pode lê-la do ambiente | — | Não |
| `CRM_ORIGENS_PERMITIDAS` | api (CORS e `azp` do Clerk) | obrigatória no boot, lista separada por vírgula, ao menos uma origem `http(s)` | Não |
| `CRM_API_PORTA` | api | `3333` | Não |
| `CRM_API_HOST` | api | `127.0.0.1` (no Docker, `0.0.0.0` pelo `compose.yaml`) | Não |
| `CRM_WORKER_ARQUIVO_VIVO` | worker (batimento do healthcheck) | sem valor: não grava nada; no Docker, `/tmp/worker-vivo` pelo `compose.yaml` | Não |
| `CRM_TRUST_PROXY` | api (`trust proxy`: de quem o `X-Forwarded-For` é aceito) | `loopback,uniquelocal` (desde a T1.4, 03/12/2026). Lista de IPs, sub-redes CIDR ou `loopback`/`linklocal`/`uniquelocal`: o cabeçalho só conta quando a conexão vem de um deles. Número (saltos) é legado e é **recusado em produção** se maior que 0; `0` = nenhum proxy | Não |
| `CRM_ORIGENS_PUBLICAS` | api (CORS da porta pública `/api/publico/v1`) | vazia (nenhuma origem de navegador aceita). Lista separada por vírgula de origens `http(s)`; sem credenciais. Origem fora da lista recebe 403 | Não |
| `CRM_PUBLICO_LIMITE_IP` | api (porta pública) | `10` envios por IP na janela | Não |
| `CRM_PUBLICO_LIMITE_CHAVE` | api (porta pública) | `300` envios por chave de formulário na janela | Não |
| `CRM_PUBLICO_JANELA_MS` | api (porta pública) | `600000` (10 min) | Não |
| `CRM_LIMITE_SEGREDO` | api (segredo do HMAC do balde de limite por IP da porta pública) | **Obrigatória em produção** (32+ caracteres; a API não sobe sem ela, lido só no boot real). Em `development`/`test` vale um valor fixo de desenvolvimento embutido no código, sem segredo real. Gerar um valor aleatório longo por ambiente; trocá-lo só zera os baldes de limite | Sim |
| `CRM_LIMITE_REQUISICOES` | api | `300` por janela | Não |
| `CRM_JANELA_LIMITE_MS` | api | `900000` (15 min) | Não |
| `NODE_ENV` | api, worker | `production` | Não |
| `LOG_LEVEL` | api, worker (pino) | `info` | Não |
| `VITE_CLERK_PUBLISHABLE_KEY` | crm (build e dev) | obrigatória no build | Não (pública) |
| `VITE_API_URL` | crm (build e dev) | obrigatória no build | Não |
| `VITE_PORTAL_CLERK_PUBLISHABLE_KEY` | portal (build e dev) | obrigatória no build | Não (pública; é a chave do app Clerk **do portal**, separado do CRM) |
| `VITE_PORTAL_API_URL` | portal (build e dev) | obrigatória no build | Não |

O Vite do CRM lista só essas duas no `envPrefix`; o do portal lista só `VITE_PORTAL_CLERK_PUBLISHABLE_KEY` e `VITE_PORTAL_API_URL`, com a mesma ressalva de prefixo. O Vite trata cada item como **prefixo**: uma variável como `VITE_API_URL_X` também entraria no bundle (dívida técnica em [pendencias.md](pendencias.md)). Nenhum segredo pode ter nome começando por `VITE_`.

### Previstas para as próximas fases

| Categoria | Onde | Segredo? |
| --- | --- | --- |
| Conexão do banco (papel de migration) | só CI/deploy | Sim |
| Segredo do webhook do Clerk | api | Sim |
| Chave do Resend | api/worker | Sim |
| Credenciais da Z-API e segredo do webhook | api/worker | Sim |
| Credenciais do Meta e segredo do webhook | api/worker | Sim |
| Chave secreta do Turnstile | api | Sim |
| Chave pública do Turnstile | landings, site (`VITE_*` ou equivalente) | Não |
| Credenciais do R2 | api/worker | Sim |
| Chave de criptografia do CPF (fora do banco) | api | Sim |
| DSN do Sentry | api, worker, crm, portal | O do navegador é público |
| URLs públicas do portal | portal | Não |
| Credencial de integração do ECOA e do Sistema Comercial | api | Sim |

Regras:
- segredos nos secrets do GitHub e no ambiente da VPS; **nunca** em commit, documento, bundle ou `VITE_*`;
- `.env` fora do Git; `.env.example` só com nomes e placeholders;
- agentes não leem nem pedem `.env`, tokens, senhas, cookies ou dumps (regra 7 do workspace).

## CI/CD

### CI (arquivo criado na Fase 0; nunca rodou no GitHub)

`.github/workflows/ci.yml`. O repositório remoto é privado: `https://github.com/mosaicolabs/CRM-EcossistemaMosaico` (`origin`, criado pelo usuário em 03/12/2026). Por decisão do usuário (03/12/2026), o workflow **não roda automaticamente**: só por disparo manual (`workflow_dispatch`), até o projeto estar mais estruturado; religar = voltar `pull_request` e `push` na `main` no `on:`. O build do CRM precisa de duas **variáveis do repositório** (Settings → Secrets and variables → Actions → Variables), não segredos: `VITE_CLERK_PUBLISHABLE_KEY` (a chave publicável da instância de desenvolvimento; é pública por natureza) e `VITE_API_URL` (para o CI basta `http://127.0.0.1:3333`, porque o build não chama a API). Sem elas o build falha de propósito. O `actionlint` não foi rodado (não instalado na máquina).

- **Gatilhos:** `pull_request` e `push` na `main`. Permissão só de leitura (`contents: read`); execuções antigas do mesmo ref são canceladas.
- **Job único `verificar`:** Ubuntu, Node 24 (`.nvmrc`), pnpm 10.33.2 (vem do `packageManager`), `pnpm install --frozen-lockfile`, depois `pnpm turbo run lint typecheck test build` e `pnpm audit --audit-level high`.
- **Filtro do Turborepo:** em pull request, `--filter="...[origin/<base>]"` (só o que mudou e quem depende disso); em push na `main`, tudo, porque comparar a `main` com `origin/main` não selecionaria nada.
- **Banco:** serviço `postgres:17-alpine` efêmero com o banco `crm_teste` (o nome termina em `_teste`, como a guarda dos testes exige) e autenticação `trust`, sem senha: o container só existe durante o job. `DATABASE_URL_TESTE` aponta para ele.
- **Build do CRM:** precisa de `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL`, lidas de **variáveis do repositório** (`vars.*`, valores públicos). `[PENDENTE: cadastrar no GitHub quando o repositório existir]`; sem elas o build do CRM falha com mensagem clara.
- **Sem segredos no YAML** e **sem job de deploy**.
- **Variável do banco de teste no Turborepo:** o turbo roda em modo `strict` e filtra o ambiente. Por isso a tarefa `test` do `turbo.json` declara `passThroughEnv: ["DATABASE_URL_TESTE"]`; sem isso, no CI (que não tem `.env`) a variável não chegaria aos testes.
- **`pnpm audit` (03/12/2026):** passa no nível `high`. O alerta alto do `effect` (GHSA-7589-6fvf-x4pw, ReDoS, via `prisma` → `@prisma/config`, que fixa `effect` 3.20.0) foi corrigido com `pnpm.overrides` no `package.json` da raiz, forçando `effect` 3.22.1 (a primeira versão corrigida, publicada em 30/07/2026). Fica 1 alerta moderado (`@stablelib/ed25519` via `@clerk/express` → `@clerk/backend` → `standardwebhooks`, sem versão corrigida), abaixo do nível que reprova; acompanhado em [pendencias.md](pendencias.md) §9.

### Planejado

- `lint → test → build → deploy`, com o deploy em job separado e só com autorização expressa, por ambiente. Uma aprovação vale para aquela ação.
- Dependabot.
- Migrations aplicadas pelo papel de migration, só no pipeline de deploy.
- Repositório **privado na organização mosaicolabs**, branch protegida e PR obrigatório ([12](12-fluxo-de-trabalho.md)).

## Ações externas que esta stack vai exigir (ADR §5)

Cada uma só com autorização expressa, no momento da fase que precisar dela:

- repositório privado na mosaicolabs;
- projetos e branches no Neon;
- aplicação no Clerk;
- Cloudflare: Tunnel, Pages, Worker, R2, Turnstile, DNS curinga;
- configuração da VPS Hostinger;
- Resend com domínio verificado;
- conta Z-API;
- apps no Meta;
- projeto no Sentry.

## Ir para produção

Passo separado de cada fase (spec §10, item 6). Exige, cada um com autorização:

1. aceite LGPD aprovado e versionado (jurídico);
2. hospedagem pronta (VPS, túnel, Neon de produção com teste de restauração);
3. domínio e DNS;
4. anti-robô ativo nos formulários públicos;
5. revisão do `revisor-seguranca` e do `guardiao-da-marca`.
