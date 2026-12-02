# Progresso — CRM Operação Mosaico

Registro do que foi de fato implementado e validado. Mais recente no topo.

## 2026-12-02 — Plano da Fase 0 escrito (aguardando aprovação)

- `plans/plan-002-fase-0-fundacao.md`: tarefas A a I, que cobrem as T0.2 a T0.5 do plano mestre. Inclui arquivos, interfaces, nomes de teste, versões exatas e o Foco de revisão da fase.
- **Versões:** conferidas no registro npm em 02/12/2026, todas publicadas há pelo menos 14 dias. Ficou o TypeScript 6.0.3, porque o typescript-eslint 8.73.0 não aceita o 7.x.
- **Prisma 7:** o suporte a `schemas`/`@@schema` (um schema por módulo) e ao adapter `PrismaPg` foi conferido pelo Context7.
- **Contraste:** texto branco sobre `#F25017` mede 3,54:1 (reprova AA em texto normal). O `#141414` mede 5,21:1 e foi proposto como provisório (D3), até o designer decidir.
- **Desvios do plano mestre propostos no plan-002, ainda não aprovados:**
  - só o módulo `acesso` nasce agora (D5);
  - o worker é o segundo ponto de entrada de `apps/api` (D4).

  Os nomes de teste do plano mestre foram mantidos.
- **Não feito:**
  - nenhum código, dependência, `git init`, banco local ou recurso externo;
  - a instância de desenvolvimento do Clerk (D2) e os commits locais (D1) dependem de autorização.

## 2026-12-02 — Produto criado: spec, plano mestre, ADR de stack e estrutura SDD

**Origem:** brainstorm com o usuário em 02/12/2026, em 7 rodadas de perguntas e mais 1 rodada da revisão independente. Seguiu-se o plano mestre e, depois, 3 rodadas sobre a stack. A pasta foi criada com `/novo-produto CRM Operacao Mosaico`.

### Criado (documentação; nenhum código)

- `docs/spec.md`: PRD do produto. **Aprovado pelo usuário** em 02/12/2026 ("Aprovo, siga").
- `plans/plan-001-plano-mestre.md`, com:
  - 8 fases e 38 tarefas;
  - a linguagem do domínio;
  - testes de aceitação;
  - o Foco de revisão (5 casos de risco).

  O usuário escolheu a execução **por subagentes**.
- `docs/adr-001-stack.md`: stack informada pelo usuário mais as lacunas fechadas. **Aprovado pelo usuário** em 02/12/2026 ("Aprovo o ADR").
- `docs/briefing.md`, `AGENTS.md`, `CLAUDE.md`, a estrutura SDD (scaffold da skill `sdd-projeto`), as guidelines em `docs/` e os agentes em `agents/` e `.claude/agents/`.
- Os arquivos antigos em `../docs/superpowers/specs|plans/` ficaram como ponteiros para os daqui.

### Decisões do usuário registradas (DEFINIDO)

- **Relação com os outros sistemas:**
  - CRM novo e separado; o Sistema Comercial Mosaico é a ferramenta de venda dos afiliados captados;
  - o site não tem banco e envia ao CRM. Registrado também em `../Site-Mosaico/docs/backend-planejado.md`, `../Site-Mosaico/AGENTS.md` e `../docs/ECOSSISTEMA.md`.
- **Banco e arquitetura:** PostgreSQL único, com jornadas em entidades distintas; Arquitetura Limpa num monólito modular.
- **Visual:** Work Sans (no lugar de Plus Jakarta Sans) e Phosphor duotone.
- **Stack:**
  - React/Vite/Tailwind/shadcn;
  - Node/Express/Prisma/TS;
  - Neon;
  - Clerk com 2FA obrigatório para usuários internos;
  - Resend, Cloudflare, Sentry, Vitest + BrowserOS neo;
  - GitHub Actions + Turborepo, com repositório privado na mosaicolabs.
- **Infraestrutura:**
  - VPS Hostinger com Docker, exposta só por Cloudflare Tunnel;
  - landings em HTML estático no R2, servidas por Worker;
  - WebSocket no inbox;
  - fila no PostgreSQL, preparada para migrar para o Upstash;
  - IA do bot decidida na Fase 4;
  - dois apps de frontend (crm./portal.);
  - Postgres local no dev e Neon separado em homologação e produção.

### Validado

- Links e agentes conferidos com `check_links.py` e `check_agents.py` da skill `sdd-projeto` (ver o relatório da sessão).

### Não validado / pendente

- **Nenhum código, dependência, repositório, banco ou recurso externo foi criado.**
- A Tarefa 0.2 (código) começa pelo `plans/plan-002-fase-0-fundacao.md`, depois que ele for aprovado.
- Pendências de negócio e jurídicas em `docs/pendencias.md`: LGPD, comissões, contrato com o Sistema Comercial, API do ECOA, horários e prazos, contas externas.
