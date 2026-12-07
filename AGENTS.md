# AGENTS.md — CRM Operação Mosaico

Este é o ponto de entrada para agentes de IA (Claude Code, Codex e outros) e para pessoas novas no projeto. O `CLAUDE.md` importa este arquivo, então não repita as regras lá.

As regras de marca, governança e ecossistema vêm do workspace: `../CLAUDE.md`, `../docs/MARCA.md`, `../docs/GOVERNANCA.md` e `../docs/ECOSSISTEMA.md`. Em caso de conflito, valem as do workspace.

## Produto

- **O que é:** o CRM que centraliza a operação comercial da Mosaico num **PostgreSQL único**. Ele:
  - recebe os leads de afiliados (Renda Mosaico), de empresas (`/para-empresas`), de compradores das landings dos parceiros, do ECOA (Rádio 88) e dos formulários de Lead Ads;
  - distribui e acompanha o atendimento, inclusive pelo WhatsApp com bot;
  - avalia e libera afiliados;
  - dá um portal a cada parceiro;
  - mostra ao CEO funil, equipe, dinheiro e marketing.
- **Tipo:** WEB. São três frentes (CRM interno, portal do parceiro e landings) mais a API e o worker.
- **Stack (ADR aprovado em 02/12/2026; base instalada na Fase 0, versões exatas em `docs/02-stack.md`):**
  - instalado: Node 24, pnpm 10.33.2 + Turborepo 2.11.12, TypeScript 6.0.3; API com Express 5 + Prisma 7 + Zod 4 + Clerk (`@clerk/express`) + pino; CRM com React 19 + Vite 8 + Tailwind 4 + componentes no padrão shadcn + **Lucide** (ícones) + **Geist** (fonte) + Clerk (`@clerk/react`) + TanStack Query + Axios; Vitest; PostgreSQL 17 local no Docker;
  - Fase 1 (Tarefa A, 03/12/2026): pg-boss 12.38.2 (fila de tarefas) e o ambiente de desenvolvimento inteiro no Docker;
  - Fase 1 (Tarefa C, 03/12/2026): date-fns 4.4.0 + @date-fns/tz 1.5.0 (horário útil no fuso `America/Sao_Paulo`);
  - Fase 1 (Tarefa H, 03/12/2026): ws 8.23.0 (WebSocket de tempo real na API);
  - Fase 1 (Tarefa I, 04/12/2026): react-router 8.5.2 (rotas do `apps/crm`, modo declarativo);
  - Fase 1 (Tarefa J, 04/12/2026): @tanstack/react-table 9.3.1 (tabela da fila de leads);
  - Fase 1 (Tarefa K, 04/12/2026): recharts 3.11.0 (gráfico do painel, carregado só na rota `/painel`);
  - Plano 004, Tarefa A (06/12/2026): lucide-react 1.88.0 (ícones) e @fontsource-variable/geist + geist-mono 5.3.1 (fonte), no lugar do Phosphor e da Work Sans, só no CRM;
  - Fase 3, Tarefa G (07/12/2026): recharts 3.11.0 no `apps/portal` (gráfico do funil, carregado só na rota `/funil`); única dependência nova da fase, justificada no `progress.md`;
  - planejado (fases seguintes): landings, imagens de produção da API e do worker, Neon, Resend, Z-API, Cloudflare (Tunnel, Pages, Worker, R2, Turnstile), Sentry.

  Detalhes em `docs/adr-001-stack.md`.
- **Estado (07/12/2026):** **Fase 0 concluída e na `main` (03/12/2026). Fase 1 (Captura + fila, `plans/plan-003-fase-1-captura-fila.md`) e plano 004 (UI shadcn) na `main` (PRs #2 e #3). Fase 2 (Afiliados, `plans/plan-005-fase-2-afiliados.md`) implementada no branch `fase-2-afiliados`, a partir da `main`, com as Tarefas A a H feitas; a revisão final (Opus) e a rodada de correções (07/12/2026) estão feitas. Branch enviado e PR #4 aberto para a `main` em 07/12/2026 (autorizado pelo usuário), aguardando merge.** **Fase 3 (portal do parceiro, `plans/plan-006-fase-3-portal.md`)** implementada no branch `fase-3-portal`, a partir da `f16f385`, com as Tarefas A a H feitas e a revisão final corrigida; não publicada (sem push, PR, deploy, envio pelo Resend ou DNS). Repositório privado `mosaicolabs/CRM-EcossistemaMosaico` (remoto `origin`). Existem o monorepo, o kernel, a infraestrutura (Prisma, unidade de trabalho, outbox, fila pg-boss), os módulos `acesso`, `catalogo` (conta, oferta, campanha, nicho, landing e chaves de formulário), `atendimento` (filas, carteiras, funis, etapas, leads, distribuição, prazos e trabalho no lead), `captacao` (porta pública `POST /api/publico/v1/leads`), `afiliados` (avaliação, critérios, nota explicável, entrevista, decisão, direcionamento e liberação manual confirmada pelo CEO; sem CPF), `parceiros` (política do portal, leituras por nível e ações do parceiro), `vendas` (venda com origem `PORTAL` ou `GESTOR`), `notificacoes` (avisos, canais `CRM`, `PORTAL` e `EMAIL`, e WebSocket `/api/crm/v1/tempo-real`) e `painel` (funil, equipe, afiliados e números do portal, só visões do schema `painel`), a API Express, o worker, o design system, o CRM com login Clerk (instância de desenvolvimento), rotas, telas de configuração, de operação e o painel, e o portal do parceiro (`apps/portal`, porta 5281, login pelo Clerk do portal, em app separado, instância de desenvolvimento). Tudo roda no Docker local. **Não validado na Fase 3:** e-mail real (adaptador falso, Resend desligado), convite pelo link do Clerk, celular real, leitores de tela, e a revisão formal do `guardiao-da-marca` sobre as telas e do `revisor-seguranca` sobre o branch; lista em `docs/relatorios/fase-3.md` §6. **Não validado:** a entrega de avisos em tempo real num navegador real (o BrowserOS neo não abre WebSocket para `127.0.0.1`), o hover e o toque reais da dica dos KPIs e os perfis sem login de teste (Fase 1); na Fase 2, também o console do navegador, o foco após Escape, o badge "Frente do lead" e os perfis gestor de afiliados, atendente e gestor de parceiro no navegador. Listas completas em `docs/pendencias.md` §10, §11 e §13 e em `docs/relatorios/fase-2.md` §6. Nada foi publicado; o CI existe no GitHub, mas só com disparo manual (decisão de 03/12/2026). Histórico em `progress.md`.
- **Não é** o Sistema Comercial Mosaico (`../../Sistema-Propostas-kanban/`). Aquele sistema é a ferramenta de venda dos afiliados já captados e continua à parte; os dois sistemas trocam dados por integração.

## Leia antes de trabalhar

1. `docs/spec.md`: o que o sistema faz e por quê.
2. `plans/plan-001-plano-mestre.md`: as fases, as tarefas, a **linguagem do domínio** e o **Foco de revisão**.
3. `docs/adr-001-stack.md`: a stack e a base de segurança.
4. `docs/README.md`: o índice das guidelines.
5. `progress.md`: o histórico real, com o mais recente no topo.
6. `agents/README.md`: quem faz o quê.
7. O plano da fase ou da tarefa, em `plans/`.

## Papéis

| Área | Agente | Referência |
| --- | --- | --- |
| Arquitetura, fronteiras e planos de fase | arquiteto | `agents/arquiteto.md` |
| Frontend (CRM interno, portal, landings) | frontend-crm | `agents/frontend-crm.md` |
| API, banco, filas e integrações | backend-dados | `agents/backend-dados.md` |
| Testes e validação no navegador | qa | `agents/qa.md` |
| Segurança, dados pessoais e infraestrutura | revisor-seguranca | `agents/revisor-seguranca.md` |
| Marca e copy voltada ao público | guardiao-da-marca (workspace) | `../.claude/agents/guardiao-da-marca.md` |

**Execução (DEFINIDO pelo usuário, 02/12/2026):** por subagentes. Um subagente implementa cada tarefa e outro revisa antes da próxima começar, e no final há uma revisão do branch inteiro.

## Comandos

Rodar na raiz do repositório, com Node 24 (`.nvmrc`) e pnpm 10.33.2 (`packageManager`). O `.env` da raiz é criado a partir do `.env.example` pelo responsável; agentes não leem o `.env`. Passo a passo e portas em `docs/11-ambiente-e-deploy.md`.

| Ação | Comando |
| --- | --- |
| Instalar (host: lint, testes, build) | `pnpm install --frozen-lockfile` |
| **Subir tudo no Docker** (db, api, worker, crm e portal; recarga automática) | `pnpm dev:up` → conferir com `docker compose ps` e `curl -s http://127.0.0.1:3333/api/crm/v1/saude` |
| Parar o ambiente (os volumes ficam) / acompanhar os logs | `pnpm dev:down` / `pnpm dev:logs` |
| Subir / parar só o PostgreSQL local | `pnpm db:up` / `pnpm db:down` (projeto Compose `crm-operacao-mosaico`, `127.0.0.1:55432`) |
| Gerar o cliente Prisma | `pnpm turbo run generate` (o turbo também gera antes de lint, typecheck, test e build) |
| Aplicar migrations no `crm_dev` | automático ao subir o serviço `api`; fora do Docker, `pnpm --filter @mosaico-crm/database migrate:deploy` |
| Criar migration nova | `pnpm --filter @mosaico-crm/database migrate:dev` (no host), depois `docker compose restart api` |
| Rodar fora do Docker (alternativa, sem misturar com o `dev:up`) | API `pnpm --filter @mosaico-crm/api dev`, worker `pnpm --filter @mosaico-crm/api worker`, CRM `pnpm --filter @mosaico-crm/crm dev` |
| Criar o primeiro CEO | `pnpm --filter @mosaico-crm/api criar-primeiro-ceo --email "<e-mail>" --nome "<nome>"` |
| Seed do catálogo (aplicado uma vez por versão, marca em `catalogo.seed_aplicado`; roda sozinho ao subir o `api` no Docker e, se falhar, não impede a subida) | `pnpm --filter @mosaico-crm/api semear-catalogo` |
| Seed do atendimento: o funil padrão (etapas EXEMPLO FICTÍCIO, em todo ambiente, criado só se não existe) e a fila reserva única do CEO (uma vez por versão, marca em `atendimento.seed_aplicado`; sem CEO ativo, espera; horário e prazo EXEMPLO FICTÍCIO só fora de produção; roda sozinho ao subir o `api`) | `pnpm --filter @mosaico-crm/api semear-atendimento` |
| Demonstração do portal: contas, leads e entregas EXEMPLO FICTÍCIO por conta de parceiro (idempotente; recusa `NODE_ENV=production`; exige CEO ativo e seeds aplicados; define horário EXEMPLO do CEO só se não houver, e o CEO entra nas filas EXEMPLO) | `docker compose exec api pnpm --filter @mosaico-crm/api semear-demo-portal` |
| Lint / typecheck / testes / build | `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build` |
| Tudo de uma vez (igual ao CI) | `pnpm verificar` (= `pnpm turbo run lint typecheck test build check:bundle`; o `check:bundle` confere que Phosphor e Work Sans ficaram fora do `dist`) |
| Auditoria de dependências | `pnpm audit --audit-level high` |

Os testes de `apps/api` precisam do PostgreSQL de pé e de `DATABASE_URL_TESTE` apontando para um banco cujo nome termine em `_teste`. O build do `apps/crm` recusa rodar sem `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL`.

**Desenvolvimento no Docker (DEFINIDO, plan-003):** a API (`127.0.0.1:3333`), o worker (outbox + fila pg-boss no schema `infra_fila`), o CRM (`127.0.0.1:5280`) e o portal (`127.0.0.1:5281`) rodam no Compose `crm-operacao-mosaico` junto do banco, com o código montado do disco. Agentes não sobem servidores soltos nem servidores de preview: usam `pnpm dev:up`. Portas publicadas só em `127.0.0.1`. A rede `mosaico-local` (apelido `crm-api` para a API) é criada por este Compose para o Site-Mosaico. Detalhes em `docs/11-ambiente-e-deploy.md`.

## Estrutura

```text
CRM-Operacao-Mosaico/
├── AGENTS.md · CLAUDE.md · progress.md
├── .claude/agents/   # subagentes nativos do Claude Code
├── .github/workflows/ci.yml   # CI no GitHub (só disparo manual por ora)
├── agents/           # referências detalhadas dos papéis
├── docs/             # spec.md, adr-001-stack.md, briefing.md, guidelines (índice em docs/README.md)
├── plans/            # plan-001-plano-mestre.md e os plan-NNN de cada fase
├── compose.yaml · docker/postgres/init/ · docker/dev/   # ambiente local no Docker (db, api, worker, crm)
├── apps/api          # API Express + worker (src/server.ts e src/worker.ts) + CLI
├── apps/crm          # CRM interno (React + Vite)
├── apps/portal       # Portal do parceiro (React + Vite, porta 5281)
├── packages/{config,kernel,database,contracts,ui}
└── (planejado) apps/landing-edge · packages/landing-renderer
```

## Regras do projeto (inegociáveis)

1. **SDD:** toda fase ou tarefa relevante começa por um plano em `plans/` e só é executada depois de aprovada. O plano mestre é o contrato: os planos de fase não mudam os nomes do domínio nem os testes de aceitação sem registrar a mudança.
2. **Jornadas separadas:** `AFILIADO`, `EMPRESA` e `COMPRADOR_PARCEIRO` ficam em entidades distintas no mesmo banco. Nenhuma fusão automática entre jornadas e nenhuma métrica somada entre elas sem rótulo.
3. **Arquitetura Limpa:**
   - o domínio não importa banco, HTTP nem provedores;
   - integrações ficam atrás de portas;
   - um módulo não lê tabelas de outro;
   - o teste de arquitetura precisa passar.
4. **Isolamento do parceiro:** todo acesso do portal é filtrado pela conta, no servidor. Papel e escopo vêm do banco do CRM, nunca do Clerk nem do cliente. Um login no Clerk sem perfil ativo no CRM é negado.
5. **Não inventar:** preço, comissão, prazo, contato, CNPJ, URL, texto jurídico ou número viram `[PENDENTE]`. Venda só existe com registro explícito de quem tem autoridade.
6. **WhatsApp:** um número só, **nunca disparo em massa**. O bot responde apenas com a base aprovada e passa ao humano em preço, comissão, contrato, reclamação e quando não sabe.
7. **Dados pessoais:**
   - nunca em logs, Sentry, URL ou `VITE_*`;
   - CPF só na formalização e criptografado;
   - sem cartão.
8. **Segredos** nunca no código, em commits ou em documentos. O `.env.example` só tem os nomes.
9. **Marca:**
   - Work Sans nos materiais da marca, **exceto o CRM, que usa Geist e Geist Mono** (DEFINIDO pelo usuário em 06/12/2026, só no CRM) e ícones Lucide;
   - `#F25017` para a ação principal; `#FB8627` e tints para destaques suaves;
   - sem neon, ciano, roxo ou gradientes;
   - logo só pelos SVGs oficiais (`../marca/logotipos/`), sobre laranja ou grafite.
10. **Validação no navegador:** sempre no **BrowserOS neo**, nunca no Playwright. Nunca limpar todos os cookies nem ler o `document.cookie` inteiro.
11. **Aprovação humana:** commit, push, PR, deploy, criação de recursos externos (Neon, Clerk, Cloudflare, VPS, Z-API, Meta, Resend, Sentry) e apagar dados, containers ou volumes.

## Definição de pronto

- Typecheck, lint e testes verdes, com o teste de arquitetura incluído.
- Os testes de aceitação da tarefa passando, como estão no plano.
- Validação no BrowserOS neo quando houver tela.
- Revisão do `revisor-seguranca` em dados, autenticação, integrações e infraestrutura.
- Revisão do `guardiao-da-marca` em UI e copy.
- `progress.md` atualizado, inclusive com o que **não** foi validado.
