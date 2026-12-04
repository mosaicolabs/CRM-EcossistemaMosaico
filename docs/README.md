# Documentação — CRM Operação Mosaico

Índice das guidelines e dos padrões do produto. Comece por aqui.

| Campo | Valor |
| --- | --- |
| Produto | CRM Operação Mosaico: recebe os leads de todas as frentes da Mosaico (afiliados, empresas, compradores de parceiros, ECOA, Lead Ads), distribui e acompanha o atendimento (inclusive pelo WhatsApp), dá aos parceiros um portal e mostra a operação ao CEO |
| Tipo | **WEB** (CRM interno, portal do parceiro e publicador de landings) com API própria |
| Stack | **Planejada** (ADR-001 proposto): React + TypeScript + Vite + Tailwind + shadcn/ui com Phosphor duotone · Node.js + Express + TypeScript + Prisma · PostgreSQL (local no Docker; Neon em homologação e produção) · Clerk · Cloudflare · Resend · Z-API. Detalhes em [02](02-stack.md) |
| Estado | **Planejado.** Spec aprovado em 02/12/2026; ADR-001 proposto, aguardando aprovação; nenhum código, nada instalado, nada publicado |
| Rodar | `[PENDENTE: definido na T0.2]` |

## Por onde começar

| Seu papel | Leia primeiro |
| --- | --- |
| Qualquer pessoa nova | [01](01-visao-geral.md) → [spec](spec.md) → `../plans/plan-001-plano-mestre.md` → [pendências](pendencias.md) |
| Arquitetura e planos | [spec](spec.md) → [ADR-001](adr-001-stack.md) → [03](03-arquitetura.md) → [02](02-stack.md) → [12](12-fluxo-de-trabalho.md) |
| Frontend (CRM, portal, landings) | [05](05-design-system.md) → [08](08-acessibilidade-e-responsividade.md) → [04](04-padroes-de-codigo.md) → [03](03-arquitetura.md) → [10](10-testes-e-qualidade.md) |
| Backend (API, banco, integrações) | [03](03-arquitetura.md) → [04](04-padroes-de-codigo.md) → [09](09-contratos-api-e-seguranca.md) → [11](11-ambiente-e-deploy.md) → [10](10-testes-e-qualidade.md) |
| QA | [10](10-testes-e-qualidade.md) → [08](08-acessibilidade-e-responsividade.md) → plano da fase em `../plans/` |
| Segurança e privacidade | [09](09-contratos-api-e-seguranca.md) → [ADR-001 §3](adr-001-stack.md) → [11](11-ambiente-e-deploy.md) → [pendências](pendencias.md) |
| Gestão comercial / CEO | [01](01-visao-geral.md) → [spec §6](spec.md) → [pendências](pendencias.md) |

## Guidelines

| # | Documento | Conteúdo |
| --- | --- | --- |
| 01 | [Visão geral](01-visao-geral.md) | O que é, jornadas, o que faz e o que não faz, relação com o Site Mosaico e o Sistema Comercial |
| 02 | [Stack e dependências](02-stack.md) | Tecnologias por camada (planejadas), regras para dependências |
| 03 | [Arquitetura](03-arquitetura.md) | Monólito modular, Arquitetura Limpa, módulos, portas, outbox, monorepo, fluxos e onde colocar cada coisa |
| 04 | [Padrões de código](04-padroes-de-codigo.md) | TypeScript, nomes do domínio, camadas, erros, segurança no código |
| 05 | [Design system](05-design-system.md) | Cores em versão suave, Work Sans, Phosphor duotone, logo, componentes base |
| 08 | [Acessibilidade e responsividade](08-acessibilidade-e-responsividade.md) | WCAG 2.2 AA, teclado, leitor de tela em tabelas e inbox, matriz de larguras |
| 09 | [Contratos de API e segurança](09-contratos-api-e-seguranca.md) | Rotas, autenticação, perfis, níveis do portal, erros, idempotência, webhooks, LGPD |
| 10 | [Testes e qualidade](10-testes-e-qualidade.md) | Vitest, integração com PostgreSQL, teste de arquitetura, BrowserOS neo, definição de pronto |
| 11 | [Ambiente e deploy](11-ambiente-e-deploy.md) | Docker local, Neon, VPS + Cloudflare Tunnel, Pages, Worker + R2, CI |
| 12 | [Fluxo de trabalho](12-fluxo-de-trabalho.md) | SDD, execução por subagentes, aprovações, registro e Git |
| 13 | [Painel e KPIs](13-painel-e-kpis.md) | Definição, fonte e visibilidade de cada número do painel; visões SQL do schema `painel` |

Números que faltam na sequência:
- **06 (animação/plataformas):** não se aplica. O CRM não tem animação de marca; o movimento segue a regra de `prefers-reduced-motion` em [08](08-acessibilidade-e-responsividade.md).
- **07 (conteúdo e copy):** será criado quando houver texto público (portal, bot, modelos de e-mail e WhatsApp, landings). Até lá vale `../../.claude/rules/copy-e-conteudo.md` do workspace e o subagente `guardiao-da-marca`.

## Documentos do produto

| Documento | Conteúdo |
| --- | --- |
| [spec.md](spec.md) | PRD de produto: intenção, objetivos, jornadas, comportamento por módulo, fases (aprovado em 02/12/2026) |
| [adr-001-stack.md](adr-001-stack.md) | Decisão de stack, estrutura do monorepo e base de segurança (**proposto**, aguardando aprovação) |
| [briefing.md](briefing.md) | Modelo de briefing do workspace, ainda não preenchido; o escopo hoje está no spec |
| [pendencias.md](pendencias.md) | Decisões abertas por responsável (papel) |

## Fora desta pasta

- `../AGENTS.md`: entrada compartilhada para agentes de IA e pessoas novas.
- `../CLAUDE.md`: o que é específico do Claude Code.
- `../agents/README.md`: papéis do time (arquiteto, frontend-crm, backend-dados, qa, revisor-seguranca) e quando usar cada um.
- `../progress.md`: histórico real do que foi feito e validado.
- `../plans/`: plano mestre (`plan-001-plano-mestre.md`) e os planos de cada fase.
- `../../docs/` (`Produtos-Mosaico/docs/`): marca, ecossistema e governança comuns a todos os produtos.
- `../../marca/`: ativos oficiais (logos, grafismos, Work Sans, manual).
- `../../Site-Mosaico/`: site da Renda Mosaico e de `/para-empresas`, que envia os formulários a este CRM.
- `../../../Sistema-Propostas-kanban/`: Sistema Comercial Mosaico, a ferramenta de venda dos afiliados. **Não é este CRM.**

## Manutenção

- Atualize o documento da área quando uma decisão mudar, com data, etiqueta e fonte. Não transforme um plano em fato nem uma recomendação em decisão.
- Enquanto o ADR-001 estiver "proposto", tudo que depende da stack fica marcado como **planejado**. Ao aprovar, registre a data no `../progress.md` e revise [02](02-stack.md), [03](03-arquitetura.md) e [11](11-ambiente-e-deploy.md).
- Comandos reais entram em [10](10-testes-e-qualidade.md), [11](11-ambiente-e-deploy.md) e no `../AGENTS.md` quando a T0.2 criar o esqueleto.
- Decisões abertas ficam em [pendencias.md](pendencias.md), e resultados no `../progress.md`.
- Criado em 02/12/2026.
