# CRM Operação Mosaico — Claude Code

Regras, estrutura e comandos compartilhados com outros agentes:

@AGENTS.md

Briefing e escopo: @docs/briefing.md

## Específico do Claude Code

- **Subagentes do produto** ficam em `.claude/agents/`, com as referências detalhadas em `agents/`:
  - `arquiteto`: planos de fase e fronteiras entre módulos;
  - `frontend-crm`: telas do CRM, do portal e das landings;
  - `backend-dados`: API, banco, filas e integrações;
  - `qa`: testes e validação no BrowserOS neo;
  - `revisor-seguranca`: revisão somente leitura.
- **Do workspace** (`../.claude/`): o subagente `guardiao-da-marca` e as skills `/revisao-marca` e `/novo-produto`. Para que fiquem disponíveis, abra a sessão em `Produtos-Mosaico/`.
- **Execução dos planos:**
  - skill `superpowers:subagent-driven-development` (DEFINIDO): um subagente por tarefa, revisão entre tarefas e revisão final do branch;
  - para criar o plano de uma fase, use a skill `sdd-projeto` (Modo B), partindo da fase correspondente em `plans/plan-001-plano-mestre.md`.
- **Segurança:** carregue a skill `security-best-practices` antes de escrever código de API (Express) ou de frontend (React). A base obrigatória está no §3 de `docs/adr-001-stack.md`.
- **Documentação de bibliotecas:** consulte pelo Context7 (Prisma, Clerk, Express, TanStack, shadcn, Cloudflare) antes de usar uma API, porque as versões mudam.
- **Navegador:** BrowserOS neo via MCP `browseros-neo`.
- **Interrogatório:** quando faltar uma decisão do usuário, pergunte em lotes de opções marcáveis, com uma recomendação. O usuário pede isso como "/grill-me".
- **Tarefas:** registre o plano no task list do app e feche cada turno com o resumo do que foi validado e do que não foi.
