# 11 — Ambiente e deploy

Como o sistema roda em desenvolvimento e vai rodar em homologação e produção. **O desenvolvimento local está implementado (Fase 0, 03/12/2026); homologação, produção e o CI no GitHub são PLANEJADOS** ([ADR-001](adr-001-stack.md)): nada foi provisionado nem publicado. **Toda ação externa** (criar conta, projeto, banco, túnel, DNS, deploy) **só acontece com autorização expressa na conversa**, uma de cada vez.

## Ambientes

| Ambiente | Banco | Onde roda | Dados | Estado |
| --- | --- | --- | --- | --- |
| **Desenvolvimento e teste** | PostgreSQL local no Docker | Máquina do desenvolvedor | Só de teste (`[PENDENTE]` e `EXEMPLO FICTÍCIO`); adaptadores de teste para os serviços externos; Clerk na instância de desenvolvimento | Implementado (Fase 0) |
| **Homologação** | Neon, projeto/branch próprio, credenciais próprias | VPS + Cloudflare (como produção) ou `[PENDENTE: plano da Fase 0/1]` | Só de teste; site apontando para a API de homologação (T1.10) | Planejado |
| **Produção** | Neon, separado de homologação, com restauração a um ponto no tempo | VPS Hostinger + Cloudflare | Reais, só depois do aceite LGPD | Planejado; passo separado de cada fase |

Credenciais distintas por ambiente (DEFINIDO). Nunca usar o banco ou as credenciais do Sistema Comercial nem de outro produto.

## Desenvolvimento local (implementado na Fase 0)

### Portas e nomes

| Peça | Endereço | Observação |
| --- | --- | --- |
| Projeto Docker Compose | `crm-operacao-mosaico` | Um projeto por produto (regra do workspace); `compose.yaml` na raiz |
| PostgreSQL 17 (`postgres:17-alpine`) | `127.0.0.1:55432` → 5432 no container | Volume `crm_pg`, healthcheck `pg_isready`. Bancos `crm_dev` e `crm_teste`, criados por `docker/postgres/init/01-bancos.sql` só na **primeira** inicialização do volume |
| API (Express) | `127.0.0.1:3333` | Padrões do código (`CRM_API_HOST`, `CRM_API_PORTA`); escuta só em loopback |
| Worker (executor do outbox) | sem porta | Segundo ponto de entrada de `apps/api` (desvio D4) |
| CRM (Vite) | `127.0.0.1:5280` | `strictPort`: falha se a porta estiver ocupada, em vez de pular para outra |

Nenhuma porta em `0.0.0.0`. As portas evitam as já usadas na máquina (5173, 5180–5182, 5190, 4173 e 9010, a do MCP do BrowserOS neo) e a 5432.

### Passo a passo

1. **Node 24 e pnpm 10.33.2** (`.nvmrc` e `packageManager`; com Corepack, `corepack enable`).
2. **Instalar:** `pnpm install --frozen-lockfile`.
3. **`.env` na raiz:** o responsável copia o `.env.example` e preenche os valores. Agentes não leem nem escrevem segredos no `.env` (regra 7 do workspace). O mesmo `.env` serve à API, ao worker, ao Prisma, aos testes e ao Vite (este lê só as `VITE_*`).
4. **Banco:** `pnpm db:up` (sobe e espera o healthcheck); `pnpm db:down` para parar (o volume fica).
5. **Cliente Prisma e migrations:** `pnpm turbo run generate` e `pnpm --filter @mosaico-crm/database migrate:deploy` (aplica em `DATABASE_URL`, o `crm_dev`). Migration nova: `migrate:dev`.
6. **Primeiro CEO:** `pnpm --filter @mosaico-crm/api criar-primeiro-ceo --email "<e-mail>" --nome "<nome>"`. Cria o usuário como convidado; o convite ao Clerk sai pelo outbox quando o worker roda. A saída mostra só o id. Atenção: os argumentos ficam visíveis na lista de processos enquanto o comando roda.
7. **Rodar:** API `pnpm --filter @mosaico-crm/api dev` (com `tsx watch`), worker `pnpm --filter @mosaico-crm/api worker` e CRM `pnpm --filter @mosaico-crm/crm dev`. `CRM_ORIGENS_PERMITIDAS` precisa incluir a origem do CRM (`http://127.0.0.1:5280`, e `http://localhost:5280` se for abrir por esse nome).
8. **Verificar:** `pnpm turbo run lint typecheck test build`. Os testes de integração da API usam `DATABASE_URL_TESTE`, aplicam as migrations no banco de teste e truncam tabelas; por isso a URL é **recusada** se o nome do banco não terminar em `_teste`.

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

### Em uso (Fase 0, `.env.example`)

| Variável | Quem lê | Padrão no código | Segredo? |
| --- | --- | --- | --- |
| `DATABASE_URL` | api, worker, CLI, Prisma (`crm_dev`) | obrigatória no boot da API e do worker | Sim |
| `DATABASE_URL_TESTE` | testes de integração da API | obrigatória nos testes; nome do banco termina em `_teste` | Sim |
| `POSTGRES_USER`, `POSTGRES_PASSWORD` | `compose.yaml` | obrigatórias para `pnpm db:up` | Sim |
| `CLERK_SECRET_KEY` | api, worker | obrigatória no boot | Sim |
| `CLERK_PUBLISHABLE_KEY` | nenhum código do repositório lê direto; fica no `.env.example` para o SDK `@clerk/express`, que pode lê-la do ambiente | — | Não |
| `CRM_ORIGENS_PERMITIDAS` | api (CORS e `azp` do Clerk) | obrigatória no boot, lista separada por vírgula, ao menos uma origem `http(s)` | Não |
| `CRM_API_PORTA` | api | `3333` | Não |
| `CRM_API_HOST` | api | `127.0.0.1` | Não |
| `CRM_TRUST_PROXY` | api | `1` (Cloudflare Tunnel → container) | Não |
| `CRM_LIMITE_REQUISICOES` | api | `300` por janela | Não |
| `CRM_JANELA_LIMITE_MS` | api | `900000` (15 min) | Não |
| `NODE_ENV` | api, worker | `production` | Não |
| `LOG_LEVEL` | api, worker (pino) | `info` | Não |
| `VITE_CLERK_PUBLISHABLE_KEY` | crm (build e dev) | obrigatória no build | Não (pública) |
| `VITE_API_URL` | crm (build e dev) | obrigatória no build | Não |

O Vite do CRM lista só essas duas no `envPrefix`. O Vite trata cada item como **prefixo**: uma variável como `VITE_API_URL_X` também entraria no bundle (dívida técnica em [pendencias.md](pendencias.md)). Nenhum segredo pode ter nome começando por `VITE_`.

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
