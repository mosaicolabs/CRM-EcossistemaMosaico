# Progresso — CRM Operação Mosaico

Registro do que foi de fato implementado e validado. Mais recente no topo.

## 2026-12-03 — Plano da Fase 1 escrito (plan-003)

- **Feito:** `plans/plan-003-fase-1-captura-fila.md` (T1.1 a T1.9, 12 tarefas A a L), status "planejado, aguardando aprovação". Nada implementado.
- **DEFINIDO pelo usuário:** T1.10 num plano do Site-Mosaico (`../Site-Mosaico/plans/plan-007-site-enviando-ao-crm.md`, escrito por subagente Opus); desenvolvimento 100% local em Docker (api, worker e crm no Compose `crm-operacao-mosaico`, código montado); horários e prazo configuráveis sem padrão; anti-robô por porta + adaptador de teste; duplicidade por telefone ou e-mail; avisos por WebSocket já na Fase 1; gestor de parceiro com vínculo de contas no cadastro.
- **Alinhado ao plan-007:** chave e idempotência no corpo (D10), rede Docker `mosaico-local` com a API em `crm-api`, `contato` de empresas com detecção de e-mail ou telefone, IP do limite pelo `X-Forwarded-For` só de proxy confiável.
- **DEFINIDO pelo usuário (03/12/2026):** D12 uma chave por serviço no `/para-empresas` (5 + "Ainda não sei"); D13 aceite com versão `PENDENTE` nos dois formulários, recusada em produção. **plan-003 e plan-007 aprovados**; execução com Sonnet alto, plan-003 primeiro e plan-007 depois das Tarefas B e F.

## 2026-12-03 — Repositório remoto ligado

- **DEFINIDO pelo usuário:** repositório privado `mosaicolabs/CRM-EcossistemaMosaico` criado por ele. Conferido como privado (sem login responde 404) e vazio antes do envio.
- **Feito:** remoto `origin` configurado; `main` (`44cb991`) e `fase-0-fundacao` enviados. Nenhum `.env` ou captura no histórico (só o `.env.example`, com nomes).
- **DEFINIDO pelo usuário:** CI automático desligado por ora (só `workflow_dispatch`); volta quando o projeto estiver mais estruturado. As variáveis `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL` já foram criadas no GitHub pelo usuário.
- **Pendente:** primeira execução do CI (manual ou ao religar); merge da Fase 0 na `main`.

## 2026-12-03 — Correções da revisão final da Fase 0

**Origem:** revisão final do branch `fase-0-fundacao` (`.superpowers/sdd/plan-002-fase-0-fundacao/final-review.md`: 0 críticos, 1 importante, 8 menores). O usuário escolheu corrigir M1, M3, M7 e M8 antes do merge na `main` local; os outros menores ficam adiados em `docs/pendencias.md` §9. O I1 foi resolvido por decisão do usuário: as capturas de `evidence/fase-0/` (com nome e e-mail) foram apagadas do git e do disco; nenhuma ref do repositório local contém `evidence/` (conferido com `git log --all -- evidence`).

### Implementado

- **M1 — Fronteira dos casos de uso:** regra nova `casos-de-uso-so-dominio-e-kernel` no `apps/api/.dependency-cruiser.cjs`. Um caso de uso só importa o próprio módulo (`dominio/` e `casos-de-uso/`), o kernel e `@mosaico-crm/contracts`; `infra/`, `http/`, `@mosaico-crm/database` (Prisma), `express`, `@clerk/*`, outros pacotes e built-ins do Node são recusados. O domínio já estava coberto por `dominio-isolado`; ganhou uma fixture que prova a recusa de `infra/` e `express`.
- **M3 — Clerk inacessível:** no `IdentidadeClerk`, falha de rede ou de JWKS ao verificar o token (`reason` `jwk-remote-failed-to-load`, `jwk-failed-to-resolve`, `secret-key-invalid`, `fetch failed`, timeout, códigos de rede em `cause`) vira `INDISPONIVEL` (503). Token inválido ou expirado continua `SEM_SESSAO` (401); na dúvida, continua 401. A falha do banco ao consultar o vínculo também vira 503, com mensagem que não culpa o provedor.
- **M8 — Outbox em `FALHOU`:** o `ExecutorOutbox` recebe um log opcional e, ao virar `FALHOU` (tentativas esgotadas, sem manipulador ou trava expirada vezes demais), registra em nível `error` só `tipo`, `id` e `tentativas`, sem os dados do evento nem o `ultimoErro`. O worker passa o logger pino.
- **M7 — Registro:** a linha "Estado" do `AGENTS.md` diz que a Fase 0 está concluída e revisada.
- **Evidências:** os documentos que citavam `evidence/fase-0/` (`progress.md`, `plans/plan-002-fase-0-fundacao.md`) agora dizem que a validação no BrowserOS neo foi feita em 03/12/2026 e está registrada em texto neste arquivo; as capturas não são versionadas. Saiu de `docs/pendencias.md` o item de borrar capturas antes do push. `evidence/` entrou no `.gitignore` da raiz.

### Validado

- TDD: os testes novos falharam antes da correção e passaram depois (M1: 2 falhas; M3: 6 falhas; M8: 3 falhas). Saídas no `final-fix-report.md` da pasta da revisão.
- `pnpm turbo run lint typecheck test build --force`: **20/20 tarefas**, **184 testes em 23 arquivos** (api 137, ui 22, crm 16, kernel 7, contracts 2), com o PostgreSQL local de pé.
- `pnpm audit --audit-level high`: exit 0; segue 1 alerta moderado (`@stablelib/ed25519`).
- O teste `codigo_real_sem_violacoes` continua verde com a regra nova: o código de `src/` já respeitava a fronteira.

### Não validado

- **CSP do build** num navegador (M6): a validação foi no `vite dev`, que não recebe a CSP.
- **Console do navegador** na validação do BrowserOS neo (a ferramenta não deu acesso ao log).
- **Desativação pela interface com duas sessões abertas** ao mesmo tempo.
- **CI no GitHub:** não há remoto; o workflow nunca rodou.
- O 503 do M3 foi testado com erros simulados no formato do `@clerk/backend`, não com o Clerk de fato fora do ar; a casca do CRM não ganhou mensagem própria para 503 nesta correção.

## 2026-12-03 — Fase 0 implementada no branch `fase-0-fundacao` (aguardando revisão final)

**Origem:** `plans/plan-002-fase-0-fundacao.md`, aprovado pelo usuário em 02/12/2026 ("Aprovo, execute"), com D1 (git local, sem remoto) e D2 (instância de desenvolvimento do Clerk) autorizados. Execução por subagentes, uma revisão por tarefa (Tarefas A a I). Commits de `44cb991` (docs) a este fechamento, no branch `fase-0-fundacao`. Nada foi enviado a remoto nem publicado.

### Implementado

- **A — Monorepo:** pnpm 10.33.2 + Turborepo 2.11.12, Node 24, TypeScript 6.0.3 estrito, ESLint, Vitest; `packages/config`; Compose `crm-operacao-mosaico` com PostgreSQL 17 em `127.0.0.1:55432` e os bancos `crm_dev` e `crm_teste`.
- **B — Teste de arquitetura** com dependency-cruiser: domínio isolado, casos de uso sem adaptadores, módulo só pela API pública, código de produção sem dublês de teste.
- **C — Kernel** (`packages/kernel`): ids, relógio, `Resultado`, erros com os códigos `VALIDACAO`, `SEM_SESSAO`, `SEM_PERMISSAO`, `NAO_ENCONTRADO`, `CONFLITO`, `LIMITE`, `INDISPONIVEL`, `INTERNO`, eventos e portas.
- **D — Infraestrutura:** Prisma 7 com vários schemas (`acesso`, `auditoria`, `infra`), unidade de trabalho, outbox transacional com executor (posse da trava, tentativas, reclaim) e guarda que recusa banco de teste sem o sufixo `_teste`.
- **E — Módulo `acesso`:** perfis, capacidades, convite, primeiro CEO, desativação, troca de perfil, auditoria; o último CEO não pode ser removido; `GESTOR_PARCEIRO` *fail-closed* sem `contaId`.
- **F — API Express:** helmet, CORS fechado, limite de requisições, corpo limitado, envelope de erro com `requestId`, logs pino sem dado pessoal, autenticação Clerk com o perfil lido do banco a cada requisição, rotas do acesso, worker e CLI `criar-primeiro-ceo`.
- **G — Design system** (`packages/ui`): tokens Mosaico, Work Sans auto-hospedada, Phosphor duotone, componentes no padrão shadcn; testes de cores proibidas, contraste e hash da fonte.
- **H — Casca do CRM** (`apps/crm`): login Clerk em pt-BR, `/eu` com nome e perfil, telas de sem acesso e de configuração ausente, CSP no build.
- **I — Fechamento:** `.github/workflows/ci.yml` (só arquivo), comandos reais no `AGENTS.md`, versões em `docs/02-stack.md`, ambiente em `docs/11-ambiente-e-deploy.md`, pendências e dívida técnica em `docs/pendencias.md`. A validação no BrowserOS neo está registrada em texto abaixo; as capturas não são versionadas (contêm dados pessoais).

### Validado

- `pnpm turbo run lint typecheck test build --force` em 03/12/2026: **20/20 tarefas**, **167 testes em 23 arquivos** (api 120, ui 22, crm 16, kernel 7, contracts 2; database sem testes próprios), com o PostgreSQL local de pé.
- Os cinco casos do Foco de revisão têm teste: `desativado_perde_acesso_na_proxima_requisicao`, `papel_do_cliente_ignorado`, `json_malformado_400_sem_stack` e `corpo_acima_do_limite_413`, `cors_origem_desconhecida_sem_allow_origin` e `nao_remove_ultimo_ceo`.
- **BrowserOS neo (03/12/2026)**, resultados registrados em texto aqui (as capturas não são versionadas, porque contêm nome e e-mail):
  - o CEO entra e vê nome e perfil;
  - um ATENDENTE convidado entra;
  - o ATENDENTE recebe 403 ao tentar desativar um usuário;
  - o CEO desativa o atendente (caso de uso no servidor, com auditoria), a sessão do Clerk é revogada e o novo login mostra "Sem acesso";
  - foco visível (anel laranja);
  - 768 px sem rolagem horizontal.
- Revisão do `guardiao-da-marca` na G (conforme) e na H (ajustes sem achado alto; a localização pt-BR foi corrigida).
- Sintaxe do `ci.yml` conferida com um parser YAML.
- `pnpm audit --audit-level high` passa (exit 0) depois do override do `effect`; resta 1 alerta moderado (`@stablelib/ed25519`, sem correção).
- Repasse de `DATABASE_URL_TESTE` pelo turbo: com `passThroughEnv`, um valor de sonda vindo só do ambiente chega aos testes (a guarda `_teste` o recusa, como esperado); sem `passThroughEnv`, o turbo descarta o valor do ambiente e os testes usam o `.env`. Ou seja, sem a correção o CI falharia.

### Não validado

- **CI no GitHub real:** não há remoto; o workflow nunca rodou. `actionlint` não está instalado, então o arquivo não passou por ele.
- Clerk de produção (não existe); só a instância de desenvolvimento foi usada.
- Console do navegador na validação (a ferramenta não deu acesso ao log; os logs da API e do Vite ficaram sem erro).
- Desativação pela interface com duas sessões abertas ao mesmo tempo; 1280 px só na tela do atendente.
- Imagem Docker de produção da API e do worker (a Fase 0 roda com `tsx`).

### Desvios do plano mestre (registrados)

- **D4:** o worker é o segundo ponto de entrada de `apps/api` (`src/worker.ts`), não um `apps/worker` separado. Os dois compartilham os módulos sem duplicação; o container separado continua planejado para o deploy.
- **D5:** só o módulo `acesso` nasce na Fase 0; os outros módulos nascem na fase que precisar deles.
- **Runtime `tsx` na Fase 0:** o kernel e os pacotes exportam `src/*.ts` sem build, então a API e o worker rodam com `tsx` (por isso `tsx` está em `dependencies`). O empacotamento de produção fica para o deploy da homologação.
- **Componentes shadcn escritos à mão** (cva + radix-ui), sem rodar a CLI (que baixa do registry remoto) e sem `components.json`.
- **`GESTOR_PARCEIRO` fail-closed sem `contaId`**, inclusive em `painel.ver`. Nota para a Fase 1: definir como o painel do gestor de parceiro passa a conta.
- **`turbo.json`:** a tarefa `build` declara `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL` em `env` e o `.env` da raiz em `inputs`, para que o cache do build mude quando elas mudam.
- **Nomes de env da API:** os do código (`CRM_API_PORTA`, `CRM_API_HOST`, `CRM_TRUST_PROXY`, `CRM_LIMITE_REQUISICOES`, `CRM_JANELA_LIMITE_MS`, `CRM_ORIGENS_PERMITIDAS`, `LOG_LEVEL`); `PORT` saiu do plano. Sem `NODE_ENV`, vale `production`.
- **`turbo.json`, tarefa `test`:** `passThroughEnv: ["DATABASE_URL_TESTE"]`, porque o turbo roda em modo `strict` e filtraria a variável no CI.
- **CI:** o filtro `--filter=...[origin/main]` do brief vale só em pull request (contra a base do PR); em push na `main` o CI roda tudo, porque a comparação com `origin/main` não selecionaria nada.

### Decisões do usuário durante a execução (DEFINIDO)

- 03/12/2026: login com Google desligado na instância de desenvolvimento do Clerk. O usuário de teste convidado foi desativado no CRM e o convite revogado no Clerk; o atendente de teste ficou INATIVO como registro.

### Dependências e justificativa

Versões exatas em `docs/02-stack.md`. Uma linha por pacote ou grupo:

- `turbo`: orquestra lint, typecheck, test e build com cache e filtro do que mudou.
- `typescript`, `@types/node`: linguagem única, modo estrito; 6.0.3 por compatibilidade com o typescript-eslint.
- `eslint`, `typescript-eslint`: lint, incluindo a proibição do `lucide-react`.
- `vitest`: testes unitários, de integração e de componente.
- `dependency-cruiser`: motor do teste de arquitetura (fronteiras de módulo e camadas).
- `express`: servidor HTTP da API (DEFINIDO no ADR).
- `@clerk/express`: verificação do token do Clerk no servidor.
- `helmet`: cabeçalhos de segurança.
- `express-rate-limit`: limite de requisições por IP.
- `pino`, `pino-http`: logs JSON com `requestId` e redação de dados pessoais.
- `dotenv`: lê o `.env` da raiz em desenvolvimento (API, worker, CLI, Prisma e testes).
- `tsx`: roda TypeScript direto na API e no worker (o kernel exporta `.ts`); runtime da Fase 0.
- `zod`: validação de toda entrada e contratos compartilhados (`packages/contracts`).
- `supertest`, `@types/supertest`, `@types/express`: testes HTTP da API e tipos.
- `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@types/pg`: ORM, migrations e driver do PostgreSQL com vários schemas.
- `react`, `react-dom`, `@types/react`, `@types/react-dom`: interface do CRM e dos componentes.
- `@clerk/react`: login no CRM, com o token só em memória pelo SDK.
- `@clerk/localizations`: tela de login em pt-BR (identidade verbal); mesmo release do `@clerk/react`.
- `@tanstack/react-query`, `axios`: busca e cache do `/eu` e tratamento de 401/403 na casca.
- `@phosphor-icons/react`: ícones duotone (Lucide proibido).
- `radix-ui`: primitivos acessíveis dos componentes (Dialog do painel lateral).
- `class-variance-authority`, `clsx`, `tailwind-merge`: variantes e junção de classes no padrão shadcn.
- `vite`, `@vitejs/plugin-react`: dev server e build do CRM.
- `tailwindcss`, `@tailwindcss/vite`: estilos com os tokens Mosaico.
- `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `jsdom`: testes de componente (o `dom` é peer exigido pelo RTL 16).
- `pnpm.overrides` `effect` 3.22.1 (transitiva do `prisma`): corrige o alerta alto GHSA-7589-6fvf-x4pw; 3.22.1 é a primeira versão corrigida e foi publicada em 30/07/2026 (mais de 14 dias). Sai quando o Prisma trouxer a versão corrigida.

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
