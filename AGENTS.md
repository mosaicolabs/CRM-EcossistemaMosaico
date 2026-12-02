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
- **Stack (ADR aprovado em 02/12/2026; nada instalado ainda):**
  - frontend: React + Vite + TypeScript, Tailwind, shadcn/ui, **Phosphor duotone** (Lucide não entra);
  - backend: Node + Express + Prisma + Zod;
  - banco: PostgreSQL/Neon;
  - serviços: Clerk, Resend, Z-API, Cloudflare (Tunnel, Pages, Worker, R2, Turnstile), Sentry;
  - monorepo pnpm + Turborepo.

  Detalhes em `docs/adr-001-stack.md`.
- **Estado:** **nenhum código escrito.** O spec e o ADR estão aprovados, o plano mestre está escrito (`plans/plan-001-plano-mestre.md`) e o plano da Fase 0 (`plans/plan-002-fase-0-fundacao.md`) aguarda aprovação (02/12/2026).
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

Definidos na Tarefa A do `plans/plan-002-fase-0-fundacao.md`.

| Ação | Comando |
| --- | --- |
| Instalar | [PENDENTE: T0.2] |
| Rodar local | [PENDENTE: T0.2] |
| Testes | [PENDENTE: T0.2] |
| Build | [PENDENTE: T0.2] |

## Estrutura

```text
CRM-Operacao-Mosaico/
├── AGENTS.md · CLAUDE.md · progress.md
├── .claude/agents/   # subagentes nativos do Claude Code
├── agents/           # referências detalhadas dos papéis
├── docs/             # spec.md, adr-001-stack.md, briefing.md, guidelines (índice em docs/README.md)
├── plans/            # plan-001-plano-mestre.md e os plan-NNN de cada fase
└── (planejado) apps/{api,worker,crm,portal,landing-edge} · packages/{database,contracts,ui,landing-renderer,config}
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
   - Work Sans;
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
