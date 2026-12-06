# 02 — Stack e dependências

Tecnologias por camada e regras para adicionar dependências. A decisão está no [ADR-001](adr-001-stack.md), aprovado em 02/12/2026. A Fase 0 instalou a base e a Fase 1 acrescentou as dependências marcadas "Fase 1" (seção abaixo, lida dos `package.json` em 03/12/2026 e conferida de novo no fechamento da Fase 1, 04/12/2026). As tabelas seguintes descrevem a stack completa: o que ainda não aparece em "Instalado na Fase 0" continua **planejado** para a fase que precisar.

Legenda da coluna "Origem": **DEFINIDO** = escolha do usuário; **RECOMENDADO** = decisão do agente, pode mudar.

## Instalado na Fase 0 e na Fase 1 (versões exatas)

Todas com versão exata (sem `^`/`~`), conferidas no registro npm em 02/12/2026 e publicadas há pelo menos 14 dias. A justificativa de cada uma está no [`../progress.md`](../progress.md) (entrada de 03/12/2026).

| Pacote | Versão | Onde | Tipo |
| --- | --- | --- | --- |
| Node.js | 24 (`.nvmrc`; `engines` `>=24 <25`) | todos | runtime |
| pnpm | 10.33.2 (`packageManager`) | raiz | gerenciador |
| turbo | 2.11.12 | raiz | dev |
| typescript | 6.0.3 (não a 7.x: o typescript-eslint 8.73.0 aceita `<6.1.0`) | raiz, config | dev |
| eslint / typescript-eslint | 10.15.0 / 8.73.0 | raiz, config | dev |
| vitest | 5.1.0 | raiz, config, crm | dev |
| @types/node | 24.19.2 | raiz, config | dev |
| express | 5.3.0 | api | runtime |
| @clerk/express | 2.1.91 | api | runtime |
| helmet | 8.3.0 | api | runtime |
| express-rate-limit | 8.7.4 | api | runtime |
| pino / pino-http | 10.4.0 / 11.0.0 | api | runtime |
| dotenv | 18.0.10 | api, database | runtime |
| tsx | 4.23.15 | api | runtime (a API e o worker rodam TS direto na Fase 0) |
| zod | 4.6.7 | api, contracts | runtime |
| date-fns / @date-fns/tz | 4.4.0 / 1.5.0 | api | runtime (Fase 1, Tarefa C: horário útil no fuso `America/Sao_Paulo`, só no adaptador `FusoSaoPaulo`) |
| dependency-cruiser | 18.8.0 | api | dev (teste de arquitetura) |
| supertest / @types/supertest | 7.3.2 / 7.2.1 | api | dev |
| @types/express | 5.0.6 | api | dev |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10.1 | database | runtime |
| pg / @types/pg | 8.23.1 / 8.23.1 | database | runtime / dev |
| react / react-dom | 19.3.1 | crm, ui | runtime |
| @types/react / @types/react-dom | 19.3.0 | crm, ui | dev |
| @clerk/react | 6.18.9 | crm | runtime |
| @clerk/localizations | 4.25.0 | crm | runtime (tela de login em pt-BR) |
| @tanstack/react-query / axios | 5.108.0 / 1.21.1 | crm | runtime |
| lucide-react | 1.88.0 | crm, ui | runtime (plano 004, Tarefa A: ícones; substitui o Phosphor, removido) |
| @fontsource-variable/geist / @fontsource-variable/geist-mono | 5.3.1 / 5.3.1 | ui | runtime (plano 004, Tarefa A: fonte Geist e Geist Mono auto-hospedadas; substituem a Work Sans no CRM) |
| recharts | 3.11.0 | crm | runtime (Fase 1, Tarefa K: gráfico do painel; carregado só na rota `/painel`) |
| react-router | 8.5.2 | crm | runtime (Fase 1, Tarefa I: rotas do CRM em modo declarativo; a casca da Fase 0 não tinha roteador) |
| @tanstack/react-table | 9.3.1 | crm | runtime (Fase 1, Tarefa J: tabela da fila de leads; só o núcleo, filtros e paginação no servidor) |
| pg-boss | 12.38.2 | api | runtime (Fase 1, Tarefa A: adaptador `FilaDeTarefasPgBoss`; schema `infra_fila`) |
| @opentelemetry/api | 1.10.0 | api (transitiva) | par do pg-boss instalado pelo pnpm (`auto-install-peers`); só a API de rastreamento, sem SDK |
| ws / @types/ws | 8.23.0 / 8.18.2 | api | runtime / dev (Fase 1, Tarefa H: WebSocket `/api/crm/v1/tempo-real`) |
| radix-ui | 1.8.1 | ui | runtime |
| class-variance-authority / clsx / tailwind-merge | 0.7.1 / 2.1.1 / 3.7.0 | ui | runtime |
| vite / @vitejs/plugin-react | 8.3.8 / 6.3.0 | crm | dev |
| tailwindcss / @tailwindcss/vite | 4.3.5 | crm, ui | dev (peer no ui) |
| @testing-library/react / @testing-library/dom / @testing-library/jest-dom / jsdom | 16.3.3 / 10.4.2 / 7.0.1 / 31.0.1 | crm, ui | dev |
| PostgreSQL | 17 (`postgres:17-alpine`) | Docker local e serviço do CI | infraestrutura |
| effect (override) | 3.22.1 (`pnpm.overrides` na raiz) | transitiva do prisma | correção do alerta GHSA-7589-6fvf-x4pw |

**Não instalado** (de propósito): a CLI do shadcn como dependência (há `packages/ui/components.json` só para a CLI via `npx`; os componentes são copiados e adaptados), Playwright. Formulários da Fase 1 usam estado controlado e os esquemas Zod do `packages/contracts` (React Hook Form não entrou). O resto das tabelas abaixo (React Hook Form, react-imask, input-otp, Zustand, Sentry, Resend, Z-API, landings) entra na fase que precisar, seguindo as regras do fim deste documento.

## Base do monorepo

| Tecnologia | Versão | Uso | Origem |
| --- | --- | --- | --- |
| Node.js | 24 | Runtime da API, do worker, dos builds e dos testes | DEFINIDO (Node) |
| TypeScript | 6.0.3 | Linguagem única do banco ao navegador, em modo estrito ([04](04-padroes-de-codigo.md)) | DEFINIDO |
| pnpm workspaces | 10.33.2 | Gerenciador de pacotes; `apps/*` e `packages/*` | DEFINIDO |
| Turborepo | 2.11.12 | Orquestra lint, test e build; no CI roda só o que mudou (`--filter=[base]`) | DEFINIDO |

## Frontend: CRM interno (`apps/crm`) e portal (`apps/portal`)

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| React + TypeScript | Interface dos dois apps | DEFINIDO |
| Vite | Dev server e build (igual ao Site-Mosaico). Next.js fica fora por regra do ecossistema | RECOMENDADO |
| Tailwind CSS | Estilos com os tokens de `packages/ui` ([05](05-design-system.md)) | DEFINIDO |
| shadcn/ui (Radix por baixo) | Componentes base adaptados à marca, em `packages/ui` | DEFINIDO |
| **Lucide** (`lucide-react`) | Todos os ícones, pelo wrapper `Icone`. **Phosphor saiu do bundle** (conferido por `check:bundle`) | DEFINIDO pelo usuário em 06/12/2026, só no CRM |
| **Geist** e **Geist Mono** (`@fontsource-variable`, auto-hospedadas) | Fonte do CRM, no lugar da Work Sans (que segue no site e nas landings) | DEFINIDO pelo usuário em 06/12/2026, só no CRM |
| React Hook Form + Zod | Formulários; schemas compartilhados com a API em `packages/contracts` | DEFINIDO |
| react-imask | Máscaras (telefone, CEP, CNPJ, CPF) | DEFINIDO |
| input-otp | Campos de código, onde houver | DEFINIDO |
| TanStack Query | Dados assíncronos e cache da API | DEFINIDO |
| Axios | Cliente HTTP com interceptors: 401 → sessão; 403/404/5xx → mensagens padronizadas; `requestId` exibido | DEFINIDO |
| Zustand | **Só** estado de interface (filtros, modais, painel aberto). Nunca token, dado pessoal ou cache da API | DEFINIDO + regra RECOMENDADA |
| TanStack Table | Tabelas densas (filas, leads, vendas) | DEFINIDO |
| Recharts | Gráficos do painel | DEFINIDO |
| date-fns + `@date-fns/tz` | Datas no fuso `America/Sao_Paulo` (horário útil e prazos) | RECOMENDADO (o usuário deixou date-fns ou Day.js) |
| Clerk (SDK React) | Login; token só em memória pelo SDK | DEFINIDO |
| Sentry (SDK do navegador) | Erros, com scrubbing de dados pessoais e **Session Replay desligado** | DEFINIDO |

CRM e portal ficam `noindex`.

## Landings (`packages/landing-renderer` e `apps/landing-edge`)

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| React + react-helmet-async | Gera HTML estático pré-renderizado ao publicar | DEFINIDO |
| Sitemap | Gerado **só** pelo publicador de landings | DEFINIDO + escopo RECOMENDADO |
| Cloudflare Worker | Resolve o host (`*.mosaicovende.com.br`) e serve o HTML publicado | DEFINIDO |
| Cloudflare R2 | Guarda o HTML publicado e a mídia das landings | DEFINIDO (landings) / RECOMENDADO (mídia) |

Para SEO/GEO/AEO das landings, use também a skill `ai-seo` (nota do usuário no ADR §1).

## Backend: API e worker (`apps/api`; o worker é o segundo ponto de entrada, desvio D4)

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| Node.js + Express + TypeScript | API HTTP do monólito modular | DEFINIDO |
| Prisma ORM | Schema, migrations e cliente server-side, em `packages/database` | DEFINIDO |
| Zod | Validação de toda entrada (corpo, `req.query`, parâmetros, webhooks) | DEFINIDO |
| Fila sobre o PostgreSQL (pg-boss 12.38.2, **instalado na Fase 1**) | Tarefas em segundo plano (verificador de prazos periódico) atrás da porta `FilaDeTarefas`, para migrar para Redis/Upstash sem tocar nos casos de uso | DEFINIDO (biblioteca resolvida na Fase 1) |
| WebSocket (`ws` 8.23.0, **instalado na Fase 1**) | Tempo real dos avisos (inbox na Fase 4), autenticado pelo token do Clerk na conexão, com reautenticação ao expirar | DEFINIDO |
| Clerk (SDK de servidor) | Verificação do token a cada requisição | DEFINIDO |
| Resend | Transporte de e-mail; os modelos ficam versionados no CRM | DEFINIDO |
| Z-API | WhatsApp, um número, atrás da porta `Mensageria` | DEFINIDO |
| Modelo de IA do bot | Escolhido na Fase 4, atrás da porta `ModeloIA` | `[PENDENTE: Fase 4]` |
| Helmet, CORS | Cabeçalhos de segurança e lista fechada de origens ([09](09-contratos-api-e-seguranca.md)) | RECOMENDADO (ADR §3) |
| Sentry (SDK Node) | Erros, com scrubbing | DEFINIDO |

## Banco

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| PostgreSQL | Banco único; um schema por módulo + auditoria + outbox | DEFINIDO |
| PostgreSQL local no Docker | Desenvolvimento e testes de integração | DEFINIDO |
| Neon | Homologação e produção, em projetos/branches separados e com credenciais distintas | DEFINIDO |

**Conferido na Fase 0:** o Prisma 7 suporta vários schemas (`schemas`/`@@schema`) com o adapter `PrismaPg`. **Estado em 04/12/2026 (Fase 1):** schemas do Prisma `acesso`, `atendimento`, `auditoria`, `captacao`, `catalogo`, `infra` e `notificacoes` (o outbox fica em `infra`). Fora do `schema.prisma`: `infra_fila` (criado pelo pg-boss) e `painel` (visões SQL de leitura, criadas por migration; regra R6 em [03](03-arquitetura.md)).

## Infraestrutura e serviços externos

| Serviço | Uso | Origem |
| --- | --- | --- |
| VPS Hostinger com Docker | API e worker em containers separados | DEFINIDO |
| Cloudflare Tunnel | Expõe a VPS sem nenhuma porta de entrada aberta; TLS, WAF e limites na Cloudflare | DEFINIDO |
| Cloudflare Pages | `crm.mosaicovende.com.br` e `portal.mosaicovende.com.br` | DEFINIDO (dois apps) + hospedagem RECOMENDADA |
| Cloudflare Turnstile | Anti-robô nos formulários públicos, validado no servidor | RECOMENDADO |
| ViaCEP | Preenchimento de endereço por CEP, com timeout e preenchimento manual | DEFINIDO |
| Meta (anúncios, páginas, Lead Ads) | Métricas e leads (Fase 6) | DEFINIDO (spec) |
| GitHub Actions | CI `lint → test → build → deploy` | DEFINIDO |

Cada serviço externo só é criado ou configurado com autorização expressa ([11](11-ambiente-e-deploy.md), ADR §5).

## Testes

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| Vitest | Unitário (casos de uso com repositórios em memória) e integração com PostgreSQL local | DEFINIDO |
| BrowserOS neo (MCP) | E2E e validação visual no navegador | DEFINIDO |
| Playwright | **Não usar** (memória do usuário, 25/11/2026) | — |

Ver [10](10-testes-e-qualidade.md).

## O que não entra

- **Next.js**, Supabase, Firebase, outro ORM ou outro provedor de autenticação.
- Qualquer outro pacote de ícones além do Lucide (o Phosphor saiu em 06/12/2026).
- **Playwright** em validações novas.
- **Token em `localStorage`** ou no Zustand.
- **Redis/Upstash** por enquanto (só se o volume pedir; ver "Revisitar se", ADR §4).

## Regras para dependências

1. **Versão exata** (sem `^` nem `~`) e publicada há pelo menos **2 semanas**. Verifique com `npm view <pacote> time --json`.
2. **Justificativa curta no `../progress.md`** para toda dependência nova. Se algumas linhas próprias resolvem, não instale.
3. **Lockfile congelado** no build e no CI; `pnpm audit` e Dependabot no CI.
4. Proibido usar `--force` ou `--legacy-peer-deps` para esconder conflito.
5. **Não trocar a stack** (nada da lista "O que não entra") sem evidência de incompatibilidade e aprovação do usuário. Uma troca vira um novo ADR.
6. Antes de usar a API de uma biblioteca, consulte a documentação atual (Context7, quando disponível): as versões mudam.
7. Licença compatível e projeto mantido; o `revisor-seguranca` confere.

## Revisitar a stack se (ADR §4)

- o volume passar de milhares de leads por dia (fila em Redis, réplicas da API);
- o Clerk não atender o "um login por empresa" do portal;
- o Prisma não suportar o modelo de schemas.
