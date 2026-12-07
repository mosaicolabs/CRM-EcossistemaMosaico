# ADR-001 — Stack do CRM Operação Mosaico

- **Data:** 02/12/2026
- **Status:** aprovado pelo usuário em 02/12/2026 ("Aprovo o ADR")
- **Contexto:**
  - spec `docs/spec.md`;
  - plano mestre `plans/plan-001-plano-mestre.md` (Tarefa 0.1);
  - a stack foi informada pelo usuário em 02/12/2026 e as lacunas fechadas em 3 lotes de perguntas;
  - a revisão de segurança seguiu o skill `security-best-practices` (Express e React).

Etiquetas: **DEFINIDO** = escolha do usuário; **RECOMENDADO** = decisão do agente, pode mudar.

## 1. Decisões

| Camada | Escolha | Origem |
| --- | --- | --- |
| Frontend | React + TypeScript + Vite, Tailwind CSS, shadcn/ui | DEFINIDO (Vite: RECOMENDADO, igual ao Site-Mosaico; Next.js fica fora por regra do ecossistema) |
| Ícones | **Lucide** (`lucide-react`), os mesmos do shadcn/ui e do Atomic CRM. Substitui o Phosphor duotone, que saiu do bundle (conferido pelo script `check:bundle`). Motivo: usar o código dos componentes shadcn sem trocar ícone a cada atualização do registro | DEFINIDO pelo usuário em 06/12/2026, só no CRM (decisão D2 do plano 004) |
| Fonte | **Geist** (texto) e **Geist Mono** (números e códigos), auto-hospedadas por `@fontsource-variable/geist` e `@fontsource-variable/geist-mono` (OFL, arquivos `.woff2` no bundle, sem Google Fonts). Substitui a Work Sans no CRM; site, landings e materiais da marca seguem com Work Sans. Motivo: o padrão visual do shadcn/ui e do Shadcn Admin | DEFINIDO pelo usuário em 06/12/2026, só no CRM (decisão D1 do plano 004) |
| Formulários e validação | React Hook Form + Zod (schemas compartilhados front/back em `packages/contracts`); máscaras com react-imask; input-otp onde houver código | DEFINIDO |
| Documentos coletados | Telefone, CEP (ViaCEP com timeout e preenchimento manual), CNPJ opcional de empresas, **CPF só na formalização do afiliado aprovado**. **Sem cartão** | DEFINIDO |
| Dados assíncronos | TanStack Query; Axios com interceptors (401 → sessão, 403/404/5xx → mensagens padronizadas, `requestId` exibido) | DEFINIDO |
| Estado de UI | Zustand, só para estado de interface (filtros, modais, painel aberto). **Nunca** token, dado pessoal ou cache da API | DEFINIDO + regra RECOMENDADA |
| Tabelas e gráficos | TanStack Table, Recharts | DEFINIDO |
| Datas | **date-fns** + `@date-fns/tz` (fuso `America/Sao_Paulo` para horário útil e prazos) | RECOMENDADO (o usuário deixou date-fns ou Day.js) |
| SEO/GEO/AEO | React Helmet-Async + geração de sitemap **só no publicador de landings**. CRM e portal ficam `noindex` | DEFINIDO + escopo RECOMENDADO | skill de ai-seo utilize ela para isso também
| Backend | Node.js + Express + TypeScript, Prisma ORM, Zod nas entradas | DEFINIDO |
| Banco | PostgreSQL no **Neon** (projetos/branches separados por ambiente); um schema por módulo | DEFINIDO |
| Fila e tarefas | **Sobre o PostgreSQL** (ex.: pg-boss), atrás da porta `FilaDeTarefas` (nome distinto da entidade `Fila` de atendimento), para poder migrar para **Redis/Upstash** sem tocar nos casos de uso | DEFINIDO |
| Tempo real (inbox) | **WebSocket**, autenticado pelo token do Clerk na conexão; reautenticação ao expirar | DEFINIDO |
| Autenticação | **Clerk**: Google + usuário/senha para os internos, **2FA obrigatório** para todo usuário interno; contas de portal num espaço separado | DEFINIDO |
| E-mail | Resend (transporte; modelos versionados no CRM) | DEFINIDO |
| WhatsApp | Z-API, um número, atrás da porta `Mensageria` | DEFINIDO (spec) |
| IA do bot | Decidir na Fase 4, atrás da porta `ModeloIA` | DEFINIDO |
| Hospedagem da API e do worker | **VPS Hostinger com Docker** (API e worker em containers separados) | DEFINIDO |
| Exposição da VPS | **Cloudflare Tunnel**: nenhuma porta de entrada aberta; TLS, WAF e limites na Cloudflare | DEFINIDO |
| Frontends | Dois apps: `crm.mosaicovende.com.br` e `portal.mosaicovende.com.br`, em Cloudflare Pages | DEFINIDO (dois apps) + hospedagem RECOMENDADA |
| Landings | HTML estático pré-renderizado (React + Helmet) gerado ao publicar, gravado no **R2** e servido por um **Cloudflare Worker** que escolhe a landing pelo host (`*.mosaicovende.com.br`) | DEFINIDO |
| Anti-robô | Cloudflare **Turnstile** nos formulários públicos, validado no servidor | RECOMENDADO |
| Arquivos | Cloudflare **R2** (documentos do bot, mídia das landings), com upload por URL assinada e validação de tipo e tamanho | RECOMENDADO |
| Monitoramento | **Sentry** no front e no back | DEFINIDO |
| Testes | Vitest (unitário e integração com PostgreSQL local); E2E e validação no **BrowserOS neo** | DEFINIDO |
| Monorepo e CI | pnpm workspaces + **Turborepo**; GitHub Actions `lint → test → build → deploy` com `turbo run ... --filter=[base]`; repositório **privado na organização mosaicolabs**, branch protegida e PR obrigatório | DEFINIDO |
| Ambientes | Dev/teste em **PostgreSQL local no Docker**; homologação e produção em Neon separados, com credenciais distintas | DEFINIDO |

## 2. Estrutura do monorepo (RECOMENDADO)

```text
CRM-Operacao-Mosaico/
  apps/
    api/              Express. src/modules/<modulo>/{dominio,casos-de-uso,adaptadores,entrada}
    worker/           executor de filas e do outbox (mesma base de código dos módulos)
    crm/              Vite + React (equipe interna)
    portal/           Vite + React (parceiros)
    landing-edge/     Cloudflare Worker: host → HTML no R2
  packages/
    database/         schema Prisma, migrations, cliente server-side
    contracts/        schemas Zod e tipos de entrada/saída (sem segredos)
    ui/               tokens Mosaico, shadcn adaptado, Lucide, Geist
    landing-renderer/ React → HTML estático (usado pela API ao publicar)
    config/           tsconfig, eslint, vitest base
```

- `api` e `worker` compartilham os módulos. O worker só registra manipuladores de fila.
- Os módulos são os do spec: acesso, captacao, atendimento, afiliados, parceiros, catalogo, marketing, vendas, notificacoes, painel.
- **A verificar na T0.2:** o suporte do Prisma a vários schemas PostgreSQL (consultar a doc atual pelo Context7). Se não atender, a alternativa é um schema único com prefixo por módulo e a regra de fronteira garantida pelo teste de arquitetura.

## 3. Base de segurança (obrigatória desde a Fase 0)

Pelo `security-best-practices` (Express/React), adaptado ao projeto.

### API

- **Autenticação por `Authorization: Bearer`** com o token do Clerk, verificado no servidor a cada requisição.
  - Sem cookie de sessão próprio, então sem CSRF clássico.
  - Se algum fluxo passar a usar cookie, entra proteção CSRF.
- **Papel e escopo vêm do banco do CRM:**
  - usuário autenticado no Clerk **sem perfil ativo no CRM é negado**;
  - recomendado deixar o cadastro do Clerk restrito (só convite);
  - conta de portal nunca acessa rotas internas.
- **Cabeçalhos e respostas:**
  - Helmet com CSP;
  - `x-powered-by` desligado;
  - 404 e handler de erro próprios, sem stack trace em produção;
  - erro com código estável e `requestId`.
- **CORS e proxy:**
  - CORS por lista fechada (crm, portal, landings);
  - `trust proxy` ajustado à topologia Cloudflare Tunnel, nunca `true` às cegas.
- **Entrada:**
  - limites de corpo (`express.json({ limit })`) e de paginação;
  - Zod em toda entrada, inclusive `req.query`.
- **Limite de requisições** na porta pública de leads e nos webhooks: no PostgreSQL agora, Upstash depois. Soma-se ao limite da Cloudflare.
- **Webhooks** (Z-API, Meta, Clerk, Sistema Comercial):
  - assinatura ou segredo validado;
  - corpo bruto preservado para a verificação;
  - deduplicação por id.
- **Chamadas para fora (SSRF):** só para hosts fixos dos provedores (ViaCEP, Meta, Z-API, Resend, Clerk), nunca para URL vinda do usuário.
- **IDs públicos** opacos (UUID), nunca sequenciais.

### Banco e dados

- **Papéis Neon separados:**
  - a aplicação usa um papel sem permissão de DDL;
  - as migrations rodam com outro papel, só no CI/deploy.
- **CPF** criptografado em nível de campo (chave fora do banco) e exibido mascarado.
- Dados pessoais **fora de logs** e do Sentry: scrubbing ligado e **Session Replay desligado**.
- **Backups e retenção:**
  - restauração a um ponto no tempo do Neon em produção;
  - teste de restauração documentado antes de ir para produção;
  - retenção de dados pessoais conforme o parecer jurídico (PENDENTE).

### Frontend

- Nenhum segredo em `VITE_*`. Só a chave publicável do Clerk e as URLs públicas.
- Token só em memória pelo SDK do Clerk, nunca em `localStorage` nem no Zustand.
- Sem `dangerouslySetInnerHTML` com conteúdo de usuário. O texto do CMS é renderizado como texto ou por blocos tipados.
- CSP e `frame-ancestors 'none'` nos dois apps.
- Source maps enviados só ao Sentry, não publicados.
- Landings: medição (GTM/Pixel) só após o consentimento, como no site. IDs de medição validados por formato no CMS, nunca HTML ou script livre.

### Infraestrutura (VPS)

- **Rede:** Cloudflare Tunnel e firewall bloqueando toda entrada. SSH só por chave, sem senha nem root, idealmente também atrás do túnel/Access.
- **Containers:** usuário não-root, sistema de arquivos só leitura onde der, healthcheck, sem inspector do Node em produção.
- **Atualizações:** de segurança automáticas no sistema operacional e rebuild periódico das imagens.

### Segredos e cadeia de suprimentos

- **Segredos:**
  - nos secrets do GitHub e no ambiente da VPS;
  - `.env.example` só com nomes;
  - nada em commit, documento ou bundle.
- **Dependências:**
  - versões exatas, publicadas há pelo menos 2 semanas;
  - `pnpm audit` e Dependabot no CI;
  - lockfile congelado no build;
  - justificativa de cada dependência no `progress.md`.

## 4. Consequências

- **Positivas:**
  - uma linguagem do banco ao navegador;
  - contratos Zod compartilhados;
  - a VPS fica invisível na internet (túnel);
  - landings rápidas e sem servidor exposto;
  - fila sem infraestrutura nova;
  - portal isolado do código do admin.
- **Custos assumidos:**
  - a Mosaico mantém a VPS: atualizações, monitoramento do host e reinício de containers;
  - o WebSocket exige conexão persistente, coerente com a VPS;
  - dois frontends e um Worker a mais no CI;
  - a migração da fila para o Upstash, se o volume pedir.
- **Revisitar se:**
  - o volume passar de milhares de leads/dia (fila em Redis, réplicas da API);
  - o Clerk não atender o "um login por empresa" do portal;
  - o Prisma não suportar o modelo de schemas.

**Clerk do portal (resolvido na Fase 3, 07/12/2026).** O "um login por empresa" ficou no Clerk, sem trocar de provedor. O portal tem **app próprio** no Clerk, separado do app do CRM, e hoje só a instância de desenvolvimento existe. O cadastro é restrito, e o CRM decide quem entra: a conta de portal precisa estar `ATIVA`, liberada pelo CEO. Um login válido sem conta ativa recebe "sem acesso". A instância de produção segue pendente (`docs/pendencias.md` §6). O item "Revisitar se" acima não disparou.

## 5. Ações externas que esta stack vai exigir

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
