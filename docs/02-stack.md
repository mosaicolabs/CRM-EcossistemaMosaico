# 02 — Stack e dependências

Tecnologias por camada e regras para adicionar dependências. A decisão está no [ADR-001](adr-001-stack.md), que ainda está **proposto**: **nada desta lista está instalado**. Ao aprovar o ADR, a T0.2 instala, e este documento passa a mostrar as versões reais lidas dos `package.json`.

Legenda da coluna "Origem": **DEFINIDO** = escolha do usuário; **RECOMENDADO** = decisão do agente, pode mudar. Coluna "Versão": em todas as linhas, **versão exata definida na instalação (regra das 2 semanas)**, salvo indicação.

## Base do monorepo

| Tecnologia | Versão | Uso | Origem |
| --- | --- | --- | --- |
| Node.js | Definida na T0.2 (o Site-Mosaico usa Node 24) | Runtime da API, do worker, dos builds e dos testes | DEFINIDO (Node) |
| TypeScript | Na instalação | Linguagem única do banco ao navegador, em modo estrito ([04](04-padroes-de-codigo.md)) | DEFINIDO |
| pnpm workspaces | Na instalação | Gerenciador de pacotes; `apps/*` e `packages/*` | DEFINIDO |
| Turborepo | Na instalação | Orquestra lint, test e build; no CI roda só o que mudou (`--filter=[base]`) | DEFINIDO |

## Frontend: CRM interno (`apps/crm`) e portal (`apps/portal`)

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| React + TypeScript | Interface dos dois apps | DEFINIDO |
| Vite | Dev server e build (igual ao Site-Mosaico). Next.js fica fora por regra do ecossistema | RECOMENDADO |
| Tailwind CSS | Estilos com os tokens de `packages/ui` ([05](05-design-system.md)) | DEFINIDO |
| shadcn/ui (Radix por baixo) | Componentes base adaptados à marca, em `packages/ui` | DEFINIDO |
| **Phosphor Icons, peso duotone** | Todos os ícones. Os ícones internos do shadcn são trocados por Phosphor; **Lucide não entra no bundle** | DEFINIDO |
| Work Sans (auto-hospedada) | Fonte única, copiada de `../../marca/fontes/Work_Sans/` | DEFINIDO |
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

## Backend: API (`apps/api`) e worker (`apps/worker`)

| Tecnologia | Uso | Origem |
| --- | --- | --- |
| Node.js + Express + TypeScript | API HTTP do monólito modular | DEFINIDO |
| Prisma ORM | Schema, migrations e cliente server-side, em `packages/database` | DEFINIDO |
| Zod | Validação de toda entrada (corpo, `req.query`, parâmetros, webhooks) | DEFINIDO |
| Fila sobre o PostgreSQL (ex.: pg-boss) | Tarefas em segundo plano e executor do outbox, atrás de uma porta, para migrar para Redis/Upstash sem tocar nos casos de uso | DEFINIDO (biblioteca exata: na T0.2/T0.3) |
| WebSocket | Tempo real do inbox, autenticado pelo token do Clerk na conexão, com reautenticação ao expirar | DEFINIDO |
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

**A verificar na T0.2:** o suporte atual do Prisma a vários schemas PostgreSQL (consultar a documentação pelo Context7). Se não atender, a alternativa é um schema único com prefixo por módulo, com a fronteira garantida pelo teste de arquitetura (ADR §2).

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
- **Lucide** e qualquer outro pacote de ícones além do Phosphor.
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
