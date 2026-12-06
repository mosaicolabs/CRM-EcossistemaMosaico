# Plano 002 — Fase 0: Fundação

> **Nota (06/12/2026):** no CRM, Work Sans e Phosphor foram substituídos por Geist e Lucide (DEFINIDO pelo usuário; ver `docs/adr-001-stack.md`). O texto abaixo é o original.

Criado em 2026-12-02. Status: **planejado, não iniciado.**

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development. Um subagente implementa cada tarefa, outro revisa antes da próxima, e no fim há uma revisão do branch inteiro. Os passos usam caixas `- [ ]`.
>
> Antes de escrever código de API ou React, carregue a skill `security-best-practices`. Antes de usar uma API de biblioteca, consulte a documentação pelo Context7 (Prisma 7, Clerk, Express 5, shadcn, Tailwind 4).

- **Agente responsável:** `arquiteto` coordena. Implementam:
  - `backend-dados`: Tarefas A a F e I;
  - `frontend-crm`: Tarefas G e H.
- **Apoio:**
  - `qa`: testes e BrowserOS neo nas Tarefas H e I;
  - `revisor-seguranca`: revisão das Tarefas D, F e H;
  - `guardiao-da-marca`: revisão das Tarefas G e H.
- **Base:**
  - `plans/plan-001-plano-mestre.md` (Fase 0: T0.2 a T0.5);
  - `docs/spec.md`;
  - `docs/adr-001-stack.md`, aprovado;
  - `docs/03-arquitetura.md`, `docs/04-padroes-de-codigo.md`, `docs/05-design-system.md`, `docs/09-contratos-api-e-seguranca.md`, `docs/10-testes-e-qualidade.md`, `docs/11-ambiente-e-deploy.md`.

**Objetivo:** fundação executável. Um monorepo com fronteiras de arquitetura verificadas e um kernel com outbox transacional. Também:
- acesso interno com perfis, convite, auditoria e 2FA (pelo Clerk);
- API Express com a base de segurança do ADR §3;
- design system do CRM;
- casca do app `crm` onde um usuário interno entra e vê o próprio perfil.

**Stack:** pnpm 10.33.2 + Turborepo, TypeScript 6.0.3, Node 24, Express 5, Prisma 7 (adapter pg, multiSchema), PostgreSQL 17 local no Docker, Zod 4, Clerk, React 19 + Vite 8 + Tailwind 4 + shadcn, Phosphor duotone, Vitest 5.

## Objetivo

1. `pnpm install && pnpm turbo run lint typecheck test build` verde na raiz, com o PostgreSQL local em Docker.
2. O teste `arquitetura.respeita-dependencias` falha contra uma violação proposital e passa no código real.
3. O outbox tem quatro garantias provadas em PostgreSQL real:
   - some junto com o rollback;
   - fica invisível até o commit;
   - é processado uma vez com executores concorrentes;
   - falha com backoff até `FALHOU`.
4. Um usuário convidado pelo CEO entra no `crm` (Clerk dev, 2FA) e vê nome e perfil vindos da API. Sem perfil ativo no CRM, o acesso é negado.

## Fora do escopo

- **Módulos de negócio** das fases 1 a 7: captação, atendimento, catálogo e o resto.
- **App `portal`, `landing-edge` e `landing-renderer`.**
- **`pg-boss`:** a porta `FilaDeTarefas` é definida agora, mas o adaptador entra na Fase 1, com o primeiro consumidor (`Prazos.verificar`).
- **Sentry, Neon, deploy e domínios:**
  - Sentry exige criar um projeto, que é ação externa; entra com a homologação;
  - Neon, VPS, Cloudflare, push e repositório remoto: nenhum agora.
- **TanStack Query, Table, Zustand, Recharts, Axios:** entram na primeira tela que precisar deles (Fase 1). Exceção: a casca da Tarefa H usa TanStack Query e Axios só para o `/eu`.

## Estado atual (diagnóstico)

- **Código:** nenhum. Pasta `CRM-Operacao-Mosaico/` só com docs, agentes e planos.
- **Ferramentas locais:** Node v24.11.1, pnpm 10.33.2, Docker 29.1.2.
- **Ativos de marca reutilizados sem alteração:**
  - `../../marca/fontes/Work_Sans/WorkSans-VariableFont_wght.ttf` (+ `OFL.txt`);
  - `../../marca/logotipos/mosaico-logo.svg` e `mosaico-icon.svg`.
- **Prisma 7 (verificado pelo Context7):**
  - exige o gerador `prisma-client` com `output` explícito, o `prisma.config.ts` com `datasource.url` e `PrismaClient({ adapter: new PrismaPg({ connectionString }) })`;
  - suporta `schemas = [...]` no datasource e `@@schema("...")` por modelo. O ADR §2 (um schema por módulo) se mantém.

### Versões (registro npm em 02/12/2026, todas publicadas há pelo menos 14 dias)

| Pacote | Versão | Observação |
| --- | --- | --- |
| typescript | 6.0.3 | **Não a 7.x**: o typescript-eslint 8.73.0 aceita `<6.1.0` |
| turbo | 2.11.12 | |
| express | 5.3.0 | |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10.1 | |
| pg / @types/pg | 8.23.1 | |
| zod | 4.6.7 | O Site-Mosaico usa a 3.25; os contratos do site são convertidos na Fase 1 |
| @clerk/express | 2.1.91 | |
| @clerk/react | 6.18.9 | |
| helmet | 8.3.0 | |
| express-rate-limit | 8.7.4 | |
| pino | 10.4.0 | Logs JSON sem dados pessoais |
| pino-http | 11.0.0 | |
| dotenv | 18.0.10 | |
| vitest | 5.1.0 | |
| supertest / @types/supertest | 7.3.2 / 7.2.1 | |
| tsx | 4.23.15 | Rodar TS em dev |
| eslint / typescript-eslint | 10.15.0 / 8.73.0 | |
| dependency-cruiser | 18.8.0 | Motor do teste de arquitetura |
| @types/node | 24.19.2 | Mesma linha do Node 24 |
| @types/express | 5.0.6 | |
| react / react-dom | 19.3.1 | |
| @types/react / @types/react-dom | 19.3.0 | |
| vite | 8.3.8 | |
| @vitejs/plugin-react | 6.3.0 | |
| tailwindcss / @tailwindcss/vite | 4.3.5 | |
| shadcn (CLI) | 4.23.0 | Só para gerar os componentes |
| radix-ui | 1.8.1 | |
| class-variance-authority / clsx / tailwind-merge | 0.7.1 / 2.1.1 / 3.7.0 | |
| @phosphor-icons/react | 2.1.10 | |
| @tanstack/react-query / axios | 5.108.0 / 1.21.1 | Só na casca da Tarefa H, para o `/eu` |
| @testing-library/react / @testing-library/jest-dom / jsdom | 16.3.3 / 7.0.1 / 31.0.1 | |

**Regras de instalação:**
- versão exata (`--save-exact`);
- lockfile congelado no CI;
- a justificativa de cada dependência vai no `progress.md`, numa linha por pacote ou grupo;
- se uma versão não instalar ou for incompatível, desça para a anterior **que também respeite as 2 semanas** e registre o motivo. Nunca `--force` nem `--legacy-peer-deps`.

## Decisões

| # | Pergunta | Recomendação |
| --- | --- | --- |
| D1 | Commits locais? | **Sim:** `git init` local, branch `fase-0-fundacao` e um commit por tarefa. A execução por subagentes revisa por diff entre commits. **Sem remoto nem push** até nova autorização (o repositório privado na mosaicolabs é ação externa) |
| D2 | Instância de desenvolvimento do Clerk agora? | **Sim, só a de *development*:** criada pelo MCP do Clerk, com 2FA obrigatório, cadastro restrito (só convite), login Google + usuário/senha. As chaves ficam só no `.env` local, nunca em commit. A Tarefa H não roda sem ela. A de produção fica para depois |
| D3 | Texto do botão primário sobre `#F25017` | **Texto `#141414` (5,21:1, passa AA).** O branco dá 3,54:1 e só passa em texto grande. Provisório até o designer decidir (pendências) |
| D4 | Onde roda o worker? | **Mesmo app `apps/api`, dois pontos de entrada** (`src/server.ts` e `src/worker.ts`), uma imagem e dois containers. Os módulos ficam compartilhados sem pacote extra. É um desvio da árvore do ADR §2, que era RECOMENDADO: `apps/worker` não é criado |
| D5 | Esqueleto de todos os módulos agora? | **Não. Só `acesso`**, que tem consumidor. Cada módulo nasce na sua fase. O teste de arquitetura cobre qualquer `modules/*` por padrão de caminho. Desvio do T0.2 do plano mestre, por causa da regra "não criar pastas vazias" (`docs/03`) |
| D6 | Primeiro CEO | **Comando local `pnpm --filter @mosaico-crm/api criar-primeiro-ceo -- --email <e-mail> --nome <nome>`.** Só funciona com zero usuários e é auditado. O e-mail é digitado por quem roda e nunca fica em arquivo |

Sem resposta do usuário, valem as recomendações. **D1 e D2 são ações que precisam do seu "sim".**

## Restrições globais (valem para todas as tarefas)

- **Nomes de pacote:** `@mosaico-crm/<nome>`. Domínio em português, com a linguagem do plano mestre. Pastas e identificadores sem acento.
- **Ambiente local:** Compose `crm-operacao-mosaico`, PostgreSQL em `127.0.0.1:55432`, bancos `crm_dev` e `crm_teste`. Nenhuma porta em `0.0.0.0`.
- **Segredos:** nunca em commit. `.env.example` só com nomes; `.env` no `.gitignore`. Nada de segredo em `VITE_*` (só `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL`).
- **Erros da API:** envelope `{"erro":{"codigo":"...","mensagem":"...","requestId":"..."}}`. Os códigos vêm do kernel: `VALIDACAO`, `SEM_SESSAO`, `SEM_PERMISSAO`, `NAO_ENCONTRADO`, `CONFLITO`, `LIMITE`, `INDISPONIVEL`, `INTERNO`.
- **Logs:** sem e-mail, nome, telefone, token nem corpo de requisição. Só `requestId`, rota, status e ids opacos.
- **Ícones:** só `@phosphor-icons/react`, peso `duotone` por padrão. `lucide-react` é proibido por regra de lint.
- **Validação no navegador:** BrowserOS neo, nunca Playwright.

## Foco de revisão (fase 0)

1. **Usuário desativado no meio da sessão:** com o token do Clerk ainda válido, a próxima requisição recebe 403 `SEM_PERMISSAO`. Nada de perfil em cache. → Tarefa F, teste `desativado_perde_acesso_na_proxima_requisicao`.
2. **Cliente tentando mandar o próprio papel** no corpo (`perfil: "CEO"`) ou no cabeçalho (`x-perfil`): ignorado. → Tarefa F, `papel_do_cliente_ignorado`.
3. **JSON malformado ou corpo acima do limite:** 400 `VALIDACAO` ou 413 `LIMITE`, no envelope, sem stack trace. → Tarefa F, `json_malformado_400_sem_stack` e `corpo_acima_do_limite_413`.
4. **Origem fora da lista de CORS:** não recebe `Access-Control-Allow-Origin`. → Tarefa F, `cors_origem_desconhecida_sem_allow_origin`.
5. **O último CEO não pode ser removido**, nem por desativação nem por troca de perfil. O sistema não pode ficar sem administrador. → Tarefa E, `nao_remove_ultimo_ceo`.

---

## Tarefa A — Monorepo e ambiente local (T0.2, parte 1)

**Arquivos:**
- **Criar na raiz:**
  - `package.json` (private, `"packageManager": "pnpm@10.33.2"`, `"engines": {"node": ">=24 <25"}`, scripts `lint`, `typecheck`, `test`, `build`, `db:up`, `db:down`, todos via `turbo run`/`docker compose`);
  - `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `turbo.json`, `.nvmrc` (`24`), `.gitignore`, `.env.example`, `compose.yaml`, `docker/postgres/init/01-bancos.sql`.
- **Criar `packages/config/`:** `package.json` (`@mosaico-crm/config`), `tsconfig.base.json`, `eslint.config.js`, `vitest.shared.ts`.

**Interfaces:**
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, `module`/`moduleResolution` `NodeNext` (apps de navegador sobrescrevem para `Bundler`), `target` ES2023.
- `eslint.config.js` exporta a config base, com `no-restricted-imports` para `lucide-react` e para qualquer `**/adaptadores/**` a partir de `**/dominio/**`. É a segunda linha de defesa; a primeira é a Tarefa B.
- `compose.yaml`: serviço `db` com imagem `postgres:17-alpine` (confirme que a tag existe), porta `127.0.0.1:55432:5432`, volume nomeado `crm_pg`, healthcheck `pg_isready`, usuário e senha de **desenvolvimento** lidos do `.env`. O `01-bancos.sql` cria `crm_dev` e `crm_teste`.
- `.env.example`, só nomes: `DATABASE_URL`, `DATABASE_URL_TESTE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `CRM_ORIGENS_PERMITIDAS`, `PORT`, `NODE_ENV`, `LOG_LEVEL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_URL`.

**Passos:**
- [ ] `git init`, branch `fase-0-fundacao` (D1). Primeiro commit só com o que já existe (docs, planos e agentes), depois de conferir que nenhum `.env` entra.
- [ ] Criar os arquivos acima. Instalar `turbo`, `typescript`, `eslint`, `typescript-eslint`, `vitest`, `@types/node` na raiz/config com versão exata.
- [ ] `pnpm db:up` → `docker compose ps` mostra `db` *healthy*. `psql` em `127.0.0.1:55432` lista `crm_dev` e `crm_teste`.
- [ ] `pnpm turbo run lint typecheck test` → verde (sem pacotes ainda: zero tarefas, sem erro).
- [ ] Commit: `chore: monorepo pnpm + turbo e PostgreSQL local`.

## Tarefa B — Teste de arquitetura e módulo `acesso` vazio (T0.2, parte 2)

**Arquivos:**
- **Criar o app:** `apps/api/package.json` (`@mosaico-crm/api`), `apps/api/tsconfig.json`, `apps/api/vitest.config.ts`.
- **Criar o módulo:** `apps/api/src/modules/acesso/index.ts`, com a API pública do módulo (por enquanto só `export {}`), e as pastas `dominio/`, `casos-de-uso/`, `adaptadores/`, `entrada/`, cada uma com um `index.ts` mínimo que a Tarefa E preenche.
- **Criar o teste:**
  - `apps/api/.dependency-cruiser.cjs`;
  - `apps/api/test/arquitetura/respeita-dependencias.test.ts`;
  - `apps/api/test/arquitetura/fixtures/violacoes/src/modules/{exemplo,outro}/...` (código de fixture, fora do `src` real).

**Interfaces, produz:**
- regras do dependency-cruiser:
  - `dominio-isolado`: `modules/X/dominio` só importa `modules/X/dominio` e `@mosaico-crm/kernel`;
  - `casos-de-uso-sem-adaptadores`: `modules/X/casos-de-uso` não importa `modules/*/adaptadores`;
  - `modulo-so-pela-api-publica`: de `modules/X/**` para `modules/Y/**` (com Y ≠ X), só `modules/Y/index.ts`;
- `rodarCruise(raiz: string): Promise<Violacao[]>`, função auxiliar do teste. Usa a API programática `cruise` do dependency-cruiser e devolve `{regra, de, para}[]`.

**Passos:**
- [ ] **Escrever o teste** `arquitetura.respeita-dependencias`, com três casos:
  - `fixture_com_violacoes_e_reprovada`: o cruise na pasta de fixtures devolve exatamente as três regras acima, cada uma pelo menos uma vez;
  - `codigo_real_sem_violacoes`: o cruise em `apps/api/src` devolve `[]`;
  - `regra_vale_para_modulo_novo`: a fixture tem um módulo `outro` criado só ali e a regra o pega sem configuração extra.
- [ ] Rodar `pnpm --filter @mosaico-crm/api test` → FALHA (ainda não há config/fixtures).
- [ ] Criar `.dependency-cruiser.cjs` e as fixtures com uma violação de cada regra.
- [ ] Rodar → PASSA. `pnpm turbo run test` na raiz roda o teste.
- [ ] Commit: `test: teste de arquitetura das fronteiras de módulo`.

## Tarefa C — Kernel puro (T0.3, parte 1)

**Arquivos:** `packages/kernel/` (`@mosaico-crm/kernel`, **zero dependências de runtime**): `src/{id,relogio,resultado,erros,evento,portas,index}.ts` e `test/*.test.ts`.

**Interfaces, produz:**
- **Ids:** `type Id = string & { readonly __marca: "Id" }`; `novoId(): Id` (UUID v4 de `crypto.randomUUID`); `ehId(v: unknown): v is Id`.
- **Relógio:**
  - `interface Relogio { agora(): Date }`;
  - `class RelogioDoSistema implements Relogio`;
  - `class RelogioFixo implements Relogio { constructor(inicio: Date); avancar(ms: number): void }`.
- **Erros:**
  - `type CodigoErro = "VALIDACAO" | "SEM_SESSAO" | "SEM_PERMISSAO" | "NAO_ENCONTRADO" | "CONFLITO" | "LIMITE" | "INDISPONIVEL" | "INTERNO"`;
  - `interface ErroDeDominio { codigo: CodigoErro; mensagem: string; detalhes?: Record<string, string> }`. Os `detalhes` nunca levam dado pessoal; servem para o nome de um campo inválido, por exemplo.
- **Resultado:**
  - `type Resultado<T, E extends ErroDeDominio = ErroDeDominio> = { ok: true; valor: T } | { ok: false; erro: E }`;
  - `ok<T>(valor: T)`, `falha(codigo: CodigoErro, mensagem: string, detalhes?)`.
- **Evento:**
  - `interface EventoDeDominio<D = unknown> { id: Id; tipo: string; versao: number; ocorridoEm: Date; dados: D }`;
  - `criarEvento<D>(tipo: string, dados: D, relogio: Relogio, versao = 1): EventoDeDominio<D>`.
- **Portas:**
  - `interface Transacao { readonly __marca: "Transacao" }` (opaca para o domínio);
  - `interface UnidadeDeTrabalho { executar<T>(fn: (tx: Transacao) => Promise<Resultado<T>>): Promise<Resultado<T>> }`. Se `fn` devolver `ok: false` ou lançar, faz rollback;
  - `interface Outbox { registrar(tx: Transacao, evento: EventoDeDominio): Promise<void> }`;
  - `type ManipuladorDeEvento = (evento: EventoDeDominio) => Promise<void>`;
  - `interface FilaDeTarefas { publicar(nome: string, dados: unknown, opcoes?: { atrasoMs?: number; chaveUnica?: string }): Promise<void> }`. O adaptador real fica para a Fase 1 (ver Fora do escopo).
- **Em memória, para testes de casos de uso:** `class UnidadeDeTrabalhoEmMemoria` (desfaz as gravações registradas quando o resultado é falha) e `class OutboxEmMemoria` (lista de eventos confirmados). Exportados de `@mosaico-crm/kernel/testes`.

**Passos:**
- [ ] Testes:
  - `novoId_gera_uuid_v4_unico` (1000 ids, sem repetição, formato v4);
  - `relogio_fixo_avanca`;
  - `falha_carrega_codigo_e_detalhes`;
  - `uow_em_memoria_descarta_eventos_quando_falha`;
  - `uow_em_memoria_descarta_eventos_quando_lanca`;
  - `uow_em_memoria_confirma_eventos_quando_ok`.
- [ ] FALHA → implementar → PASSA. `pnpm turbo run lint typecheck test` verde.
- [ ] Commit: `feat(kernel): ids, relógio, resultado, erros, eventos e portas`.

## Tarefa D — Banco, unidade de trabalho e outbox (T0.3, parte 2)

**Arquivos:**
- **`packages/database/`** (`@mosaico-crm/database`):
  - `prisma/schema.prisma`;
  - `prisma.config.ts`;
  - `prisma/migrations/`;
  - `src/cliente.ts`;
  - `src/index.ts`;
  - `.gitignore` (inclui `src/generated/`).
- **`apps/api/src/infra/`:**
  - `banco/unidade-de-trabalho-prisma.ts`;
  - `outbox/outbox-prisma.ts`;
  - `outbox/executor-outbox.ts`.
- **Testes:**
  - `apps/api/test/integracao/outbox.test.ts`;
  - `apps/api/test/integracao/setup-banco.ts` (globalSetup: aplica as migrations em `crm_teste`; cada teste trunca as tabelas que usa).

**Schema (Prisma 7):**
- **Gerador e datasource:**
  - `generator client { provider = "prisma-client"; output = "../src/generated/prisma" }`;
  - `datasource db { provider = "postgresql"; schemas = ["acesso", "auditoria", "infra"] }`.
- **Modelo `OutboxEvento`** (`@@schema("infra")`, tabela `outbox_evento`):
  - `id` uuid, `tipo`, `versao` int, `dados` jsonb, `ocorridoEm`;
  - `estado` enum `EstadoOutbox { PENDENTE PROCESSANDO PROCESSADO FALHOU }` (`@@schema("infra")`);
  - `tentativas` int, padrão 0;
  - `proximaTentativaEm` timestamptz;
  - `travadoAte` timestamptz?;
  - `ultimoErro` varchar(300)?, só `nome: mensagem` truncada;
  - `processadoEm`?;
  - índice `(estado, proximaTentativaEm)`.
- `Usuario`, `UsuarioConta` e `RegistroAuditoria` ficam para a Tarefa E.

**Interfaces, produz:**
- `criarClientePrisma(url: string): PrismaClient`, com `PrismaPg` adapter;
- `class UnidadeDeTrabalhoPrisma implements UnidadeDeTrabalho`: `$transaction` interativa; `Transacao` envolve o `tx` do Prisma; `obterTx(t: Transacao)`, só para os adaptadores;
- `class OutboxPrisma implements Outbox`;
- `class ExecutorOutbox { constructor(prisma, manipuladores: Record<string, ManipuladorDeEvento>, relogio: Relogio, opcoes: { lote: number; maxTentativas: number; backoffBaseMs: number; travaMs: number }); processarPendentes(): Promise<{ processados: number; falharam: number }> }`.

**Como o executor reivindica eventos:**
- numa transação curta: `UPDATE ... SET estado='PROCESSANDO', travadoAte=agora+travaMs WHERE id IN (SELECT id ... WHERE (estado='PENDENTE' AND proximaTentativaEm<=agora) OR (estado='PROCESSANDO' AND travadoAte<agora) ORDER BY ocorridoEm LIMIT lote FOR UPDATE SKIP LOCKED) RETURNING *` (SQL bruto parametrizado);
- chama o manipulador **fora** da transação;
- sucesso → `PROCESSADO`;
- erro → `tentativas+1` e `proximaTentativaEm = agora + backoffBaseMs * 2^(tentativas-1)`. Ao atingir `maxTentativas`, vai para `FALHOU`;
- tipo sem manipulador → `FALHOU` com o erro `SEM_MANIPULADOR`.

**Passos:**
- [ ] Testes de integração (PostgreSQL real, `crm_teste`), valores padrão `lote 10, maxTentativas 5, backoffBaseMs 1000, travaMs 30000`, `RelogioFixo`:
  - `evento_some_junto_com_rollback`: `executar` registra um evento e devolve `falha(...)` → 0 linhas em `outbox_evento`. O mesmo vale quando `fn` lança;
  - `evento_invisivel_ate_o_commit`: com a transação aberta (o `fn` aguarda uma promessa controlada pelo teste), `processarPendentes()` em outra conexão devolve `processados: 0`. Depois do commit, devolve `1`;
  - `evento_processado_uma_vez`: 20 eventos e 3 executores rodando `processarPendentes()` em paralelo → cada manipulador é chamado exatamente uma vez por evento (contador por id);
  - `falha_com_backoff`: com `maxTentativas: 3`, um manipulador que sempre lança. Avançando o relógio 1 s e depois 2 s, são feitas 3 tentativas e o estado vira `FALHOU`, com `tentativas = 3` e `ultimoErro` legível; antes de cada prazo, `processarPendentes()` não tenta;
  - `ultimo_erro_truncado_sem_dados_do_evento`: o manipulador lança `new Error("x".repeat(1000))` → `ultimoErro` tem no máximo 300 caracteres e não contém `dados`;
  - `trava_expirada_e_reprocessada`: um evento `PROCESSANDO` com `travadoAte` no passado volta a ser processado.
- [ ] Rodar → FALHA → `prisma migrate dev --name fundacao_outbox` (em `crm_dev`) → implementar → PASSA.
- [ ] Commit: `feat(infra): prisma multiSchema, unidade de trabalho e outbox com executor`.
- [ ] Revisão do `revisor-seguranca`: SQL bruto parametrizado, nenhum dado de evento em log ou `ultimoErro`.

## Tarefa E — Domínio e casos de uso do `acesso`, e auditoria (T0.4, parte 1)

**Arquivos:**
- **`apps/api/src/modules/acesso/dominio/`:** `perfil.ts`, `capacidades.ts`, `usuario.ts`, `eventos.ts`.
- **`apps/api/src/modules/acesso/casos-de-uso/`:**
  - `portas.ts`: `RepositorioUsuarios`, `Identidade`, `Auditoria`;
  - `obter-usuario-atual.ts`, `exigir.ts` (função pura), `convidar-usuario.ts`, `alterar-perfil.ts`, `desativar-usuario.ts`, `criar-primeiro-ceo.ts`.
- **`apps/api/src/modules/acesso/adaptadores/`:** `repositorio-usuarios-prisma.ts`, `repositorio-usuarios-memoria.ts`, `auditoria-prisma.ts`, `auditoria-memoria.ts`, `identidade-de-teste.ts`.
- **`apps/api/src/modules/acesso/index.ts`:** a API pública.
- **Schema e testes:** `packages/database/prisma/schema.prisma` (modelos novos, migration `acesso_e_auditoria`) e `apps/api/test/acesso/*.test.ts`.

**Domínio:**
- **Perfis e estados:**
  - `type Perfil = "CEO" | "GESTOR_PARCEIRO" | "GESTOR_AFILIADOS" | "ATENDENTE"`;
  - `type EstadoUsuario = "CONVIDADO" | "ATIVO" | "INATIVO"`.
- **Capacidades:** `type Capacidade = "usuarios.gerenciar" | "auditoria.ver" | "catalogo.configurar" | "leads.ver" | "leads.trabalhar" | "afiliados.avaliar" | "painel.ver"`.
- **`CAPACIDADES_POR_PERFIL`:**

  | Perfil | Capacidades |
  | --- | --- |
  | CEO | todas |
  | GESTOR_PARCEIRO | `leads.ver`, `leads.trabalhar`, `painel.ver`, com escopo de contas |
  | GESTOR_AFILIADOS | `afiliados.avaliar`, `leads.ver`, `leads.trabalhar`, `painel.ver` |
  | ATENDENTE | `leads.ver`, `leads.trabalhar` |

  O escopo do atendente por fila chega na Fase 1.
- **`Usuario`:** `{ id: Id; idExterno: string | null; email: string; nome: string; perfil: Perfil; estado: EstadoUsuario; contasNaCarteira: Id[]; criadoEm; atualizadoEm }`.

**Prisma:**
- `Usuario` (`@@schema("acesso")`, `email` único em minúsculas, `idExterno` único opcional);
- `UsuarioConta` (`@@schema("acesso")`, `usuarioId` + `contaId` uuid, **sem** FK para o catálogo, que é outro módulo);
- `RegistroAuditoria` (`@@schema("auditoria")`: `id`, `atorId`, `acao`, `alvoTipo`, `alvoId`, `requestId`, `ocorridoEm`, `metadados` jsonb **sem dados pessoais**).

**Interfaces, produz (casos de uso, todos `→ Promise<Resultado<...>>`):**
- **`ObterUsuarioAtual({ idExterno, emailVerificado })`:**
  - procura por `idExterno`;
  - se não achar, procura um `CONVIDADO` com o mesmo e-mail verificado e **vincula** (vira `ATIVO`, com auditoria);
  - `INATIVO` ou inexistente → `SEM_PERMISSAO`.
- **`exigir(usuario, capacidade, escopo?: { contaId?: Id }): Resultado<void>`** (exportado por `modules/acesso/index.ts`; é o `Acesso.exigir` do plano mestre): `SEM_PERMISSAO` quando o perfil não tem a capacidade ou quando é `GESTOR_PARCEIRO` com `contaId` fora da carteira.
- **`ConvidarUsuario(ator, { email, nome, perfil, contas? })`:**
  - exige `usuarios.gerenciar`;
  - e-mail já existente → `CONFLITO`;
  - chama `Identidade.convidar(email)` **depois** do commit, via outbox (evento `UsuarioConvidado`, cujo manipulador chama a porta).
- **`AlterarPerfil(ator, usuarioId, perfil, contas?)`** e **`DesativarUsuario(ator, usuarioId)`:** exigem `usuarios.gerenciar`. A desativação emite `UsuarioDesativado`, que chama `Identidade.revogarSessoes(idExterno)` pelo outbox.
- **`CriarPrimeiroCeo({ email, nome })`:** só com zero usuários; senão `CONFLITO`.
- **Portas:**
  - `Identidade { verificarToken(token: string): Promise<Resultado<{ idExterno: string; emailVerificado: string | null }>>; convidar(email: string): Promise<void>; revogarSessoes(idExterno: string): Promise<void> }`;
  - `Auditoria { registrar(tx: Transacao, r: { atorId: Id | "sistema"; acao: string; alvoTipo: string; alvoId: Id; requestId: string; metadados?: Record<string, string> }): Promise<void> }`.

**Passos:**
- [ ] Testes de unidade (repositórios, auditoria e outbox em memória, `RelogioFixo`):
  - `atendente_nao_configura_catalogo` (nome do plano mestre);
  - `atendente_nao_gerencia_usuarios`;
  - `gestor_parceiro_so_ve_suas_contas` (`exigir(gestor, "leads.ver", { contaId: fora })` → `SEM_PERMISSAO`; dentro → ok);
  - `usuario_inativo_negado`;
  - `conta_de_portal_nao_entra_no_crm` (nome do plano mestre: identidade válida no Clerk sem usuário interno → `SEM_PERMISSAO`);
  - `convidado_vinculado_pelo_email_verificado`;
  - `convidado_nao_vincula_sem_email_verificado`;
  - `convite_email_duplicado_conflito` (compara em minúsculas);
  - `toda_alteracao_auditada` (convidar, alterar perfil, desativar, vincular e criar o primeiro CEO geram 1 registro cada, sem e-mail nem nome nos metadados);
  - `nao_remove_ultimo_ceo` (desativar ou rebaixar o único CEO ativo → `CONFLITO`);
  - `primeiro_ceo_so_quando_nao_ha_usuarios`;
  - `convite_dispara_identidade_so_apos_commit` (falha na gravação → nenhum evento `UsuarioConvidado`);
  - `sem_fire_and_forget` (nome do plano mestre: um espião da porta `Identidade` comprova que nenhuma chamada externa acontece dentro de `executar`; `convidar` e `revogarSessoes` só rodam pelo manipulador do outbox).
- [ ] FALHA → implementar → PASSA. Migration `acesso_e_auditoria`.
- [ ] Teste de integração `repositorio_prisma_respeita_contrato`: a mesma bateria de contrato roda contra o repositório em memória e contra o Prisma.
- [ ] Commit: `feat(acesso): perfis, capacidades, convite, desativação e auditoria`.

## Tarefa F — API HTTP segura e adaptador do Clerk (T0.4, parte 2)

**Arquivos:**
- **`apps/api/src/http/`:** `app.ts`, `middlewares/{request-id,autenticacao,erros,nao-encontrado}.ts`, `config.ts` (lê e valida o ambiente com Zod; falta de variável obrigatória derruba o boot com uma mensagem sem valores).
- **`apps/api/src/modules/acesso/`:** `entrada/rotas.ts` e `adaptadores/identidade-clerk.ts`.
- **Pontos de entrada:** `apps/api/src/server.ts`, `apps/api/src/worker.ts` (laço do `ExecutorOutbox`, intervalo de 2 s, encerramento limpo com SIGTERM) e `apps/api/src/cli/criar-primeiro-ceo.ts`.
- **Contratos e testes:** `packages/contracts/` (`@mosaico-crm/contracts`, com `src/erro.ts`, `src/acesso.ts` e os schemas Zod das rotas abaixo) e `apps/api/test/http/*.test.ts` (supertest + `IdentidadeDeTeste`).

**Interfaces, produz:**
- **`criarApp(deps: DependenciasApp): Express`**, onde `DependenciasApp = { config, identidade: Identidade, casosDeUso, logger }`. A ordem dos middlewares é:
  - `app.disable("x-powered-by")`;
  - `helmet()` com CSP `default-src 'none'; frame-ancestors 'none'` (é uma API JSON);
  - `trust proxy` = `1` (um salto: Cloudflare Tunnel → container), configurável;
  - request-id (gera um UUID; um cabeçalho de entrada só é aceito se for UUID válido);
  - `pino-http` sem corpo e sem cabeçalho `authorization`;
  - CORS por lista fechada vinda de `CRM_ORIGENS_PERMITIDAS`, só com `Authorization` e `Content-Type`, sem credenciais por cookie;
  - `express.json({ limit: "100kb" })`;
  - `express-rate-limit` em memória por enquanto (300 req/15 min por IP nas rotas `/api/crm`). O armazenamento compartilhado entra com várias instâncias;
  - rotas;
  - 404 no envelope;
  - erro no envelope (sem stack fora de `NODE_ENV=development`).
- **Autenticação:** só `Authorization: Bearer <token>`.
  - `IdentidadeClerk.verificarToken` usa `verifyToken` do `@clerk/express`, com `authorizedParties` = origens permitidas.
  - Depois disso, `ObterUsuarioAtual` roda **a cada requisição**, sem cache de perfil.
  - O e-mail verificado vem de `clerkClient.users.getUser` só quando ainda não existe vínculo.
- **Rotas (`/api/crm/v1`):**
  - `GET /eu` → `{ id, nome, perfil, capacidades[] }`;
  - `POST /usuarios/convites`;
  - `PATCH /usuarios/:id/perfil`;
  - `POST /usuarios/:id/desativar`;
  - `GET /usuarios` (só `usuarios.gerenciar`, paginado com `limite ≤ 50`).
- **Saúde:** `GET /api/saude` → `{ ok: true }`, sem versão nem detalhes.

**Passos:**
- [ ] Testes HTTP:
  - `sem_token_401_SEM_SESSAO`;
  - `token_invalido_401`;
  - `eu_devolve_perfil_e_capacidades`;
  - `desativado_perde_acesso_na_proxima_requisicao` (Foco nº 1);
  - `papel_do_cliente_ignorado` (Foco nº 2: corpo `perfil:"CEO"` e cabeçalho `x-perfil: CEO` vindos de um ATENDENTE → 403 ao convidar);
  - `json_malformado_400_sem_stack` (Foco nº 3);
  - `corpo_acima_do_limite_413` (Foco nº 3);
  - `cors_origem_desconhecida_sem_allow_origin` (Foco nº 4);
  - `cors_origem_permitida_ok`;
  - `rota_inexistente_404_no_envelope`;
  - `sem_x_powered_by_e_com_headers_helmet`;
  - `erro_interno_vira_500_INTERNO_com_requestId_sem_stack`;
  - `request_id_invalido_do_cliente_substituido`;
  - `query_com_parametro_repetido_rejeitada` (`?limite=1&limite=2` → 400).
- [ ] Teste `log_nao_contem_email_nem_authorization`: captura a saída do logger num convite e verifica que nem o e-mail nem `Bearer` aparecem.
- [ ] FALHA → implementar → PASSA.
- [ ] Teste do CLI: `criar_primeiro_ceo_recusa_com_usuarios_existentes`.
- [ ] Commit: `feat(api): app Express seguro, autenticação Clerk e rotas do acesso`.
- [ ] Revisão do `revisor-seguranca` com o checklist do ADR §3 e a skill `security-best-practices` (Express).

## Tarefa G — Design system do CRM (T0.5, parte 1)

**Arquivos:**
- **`packages/ui/`** (`@mosaico-crm/ui`):
  - `src/estilos/tokens.css`, `src/estilos/fontes.css`, `src/estilos/base.css`;
  - `src/fontes/WorkSans-VariableFont_wght.ttf` + `OFL.txt`, copiados sem alteração de `../../marca/fontes/Work_Sans/`;
  - `src/componentes/{botao,badge-etapa,tabela,campo-filtro,painel-lateral,estado-vazio,estado-carregando,estado-erro,icone}.tsx`;
  - `src/index.ts`;
  - `components.json` (shadcn);
  - `test/*.test.ts(x)`.

**Tokens (CSS custom properties, fonte única, expostos ao Tailwind 4 via `@theme`):**
- **Marca:** `--cor-marca: #F25017`, `--cor-marca-apoio: #FB8627`, `--cor-branco: #FFFFFF`.
- **Texto sobre a marca:** `--cor-texto-sobre-marca: #141414` (D3).
- **Tints da marca:** `--cor-marca-50`, `-100`, `-200`, derivados de `#F25017`/`#FB8627` misturados ao branco, para seleção e destaques.
- **Neutros funcionais:** `--cor-fundo`, `--cor-superficie`, `--cor-borda`, `--cor-texto`, `--cor-texto-suave`, `--cor-grafite` (área do logo).
- **Status funcionais:** `--cor-sucesso`, `--cor-aviso`, `--cor-erro`, `--cor-info`, cada um com `-fundo`.
- **Foco:** `--anel-foco: #F25017`, com 2 px de espessura e 2 px de afastamento.

Os valores exatos de neutros e status são escolhidos pelo implementador e precisam passar nos testes abaixo. O designer pode trocá-los (pendência).

**Componentes:**
- **Botão:** cva com variantes `primario | secundario | ghost | destrutivo` e tamanhos `sm | md`. `focus-visible` com o anel de foco. Gerado pela CLI do shadcn e com os imports de ícone trocados por Phosphor.
- **Ícone:** `Icone`, um wrapper que aplica `weight="duotone"` por padrão.
- **Painel lateral:** Dialog do radix-ui.
- **Tabela:** só os primitivos estilizados; o TanStack Table entra na Fase 1.

**Passos:**
- [ ] Testes:
  - `contraste_AA_dos_tokens`:
    - o teste lê o `tokens.css` e verifica pares declarados numa tabela do próprio teste;
    - texto normal precisa de ≥ 4,5:1: `--cor-texto`/`--cor-fundo`, `--cor-texto`/`--cor-superficie`, `--cor-texto-suave`/`--cor-fundo`, `--cor-texto-sobre-marca`/`--cor-marca`, e cada status sobre o seu `-fundo`;
    - componentes de UI e foco precisam de ≥ 3:1: `--anel-foco`/`--cor-fundo` e `--cor-borda` contra o fundo onde ela delimita controle;
  - `nenhuma_cor_proibida`:
    - nenhum token com matiz HSL entre 170° e 200° (ciano) ou entre 260° e 310° (roxo/violeta) e saturação ≥ 35%;
    - nenhum `gradient(` em `packages/ui/src` nem em `apps/*/src`;
  - `foco_visivel_em_todos_os_botoes`: renderiza as 4 variantes e verifica a classe `focus-visible:` do anel e que nenhuma tem `outline-none` sem substituto;
  - `icone_padrao_duotone`;
  - `sem_lucide_no_repositorio` (nenhum `lucide-react` em `package.json`, lockfile ou imports);
  - `fonte_work_sans_local` (`fontes.css` aponta para o arquivo local, não para Google Fonts).
- [ ] FALHA → implementar → PASSA.
- [ ] Commit: `feat(ui): tokens Mosaico, Work Sans, Phosphor e componentes base`.

## Tarefa H — Casca do app `crm` com login (T0.5, parte 2)

**Pré-requisito:** D2. A instância *development* do Clerk está criada e as chaves estão no `.env` local.

**Arquivos:** `apps/crm/` (`@mosaico-crm/crm`):
- `index.html` (`<meta name="robots" content="noindex">`, CSP por meta);
- `vite.config.ts` (porta `127.0.0.1:5280`);
- `src/main.tsx` (`ClerkProvider` com `VITE_CLERK_PUBLISHABLE_KEY`);
- `src/app/{casca,menu-lateral,rotas}.tsx`;
- `src/api/cliente.ts`: Axios com `baseURL = VITE_API_URL`. O interceptor injeta o token do Clerk (`getToken()`) em `Authorization`, trata 401 (volta ao login), 403 (tela "sem acesso") e 5xx (mensagem com `requestId`);
- `src/paginas/{entrar,inicio,sem-acesso}.tsx`;
- `public/brand/mosaico-logo.svg`, copiado sem alteração;
- `test/*.test.tsx`.

**Comportamento:**
- sem sessão → página de entrada do Clerk (Google + usuário/senha, 2FA pela instância);
- com sessão → `GET /api/crm/v1/eu` (TanStack Query) → casca com menu lateral. O logo fica sobre `--cor-grafite`, e o nome e o perfil do usuário aparecem no topo;
- 403 → "Seu acesso ainda não foi liberado. Fale com o administrador da Mosaico.";
- token só pelo SDK do Clerk, em memória: nada em `localStorage` nem no estado global.

**Passos:**
- [ ] Testes de componente com um mock do cliente de API (não do Clerk real):
  - `sem_sessao_mostra_entrar`;
  - `com_perfil_mostra_nome_e_perfil`;
  - `403_mostra_sem_acesso`;
  - `erro_5xx_mostra_request_id`;
  - `nenhum_token_em_localStorage` (o espião de `localStorage.setItem` nunca recebe valor com `ey`).
- [ ] FALHA → implementar → PASSA.
- [ ] Validação no BrowserOS neo, em 1280, 1440 e 768, com a API e o `crm` locais:
  1. entrar com o primeiro CEO (D6) → ver nome e perfil;
  2. convidar um ATENDENTE pela API (curl com o token do CEO) → o atendente entra e vê o perfil;
  3. o CEO desativa o atendente → a próxima requisição do atendente mostra "sem acesso";
  4. o console sem erros; o foco visível navegando por Tab.

  Capturas em `evidence/fase-0/`. *(Nota de 03/12/2026: a validação no BrowserOS neo foi feita em 03/12/2026 e os resultados estão registrados em texto no `progress.md`; as capturas não são versionadas, porque contêm dados pessoais, e `evidence/` está no `.gitignore`.)*
- [ ] Revisões: o `guardiao-da-marca` (logo, cores, fonte, textos) e o `revisor-seguranca` (CSP, token, CORS de ponta a ponta).
- [ ] Commit: `feat(crm): casca do app com login Clerk e perfil do usuário`.

## Tarefa I — CI local, comandos e registro (fechamento)

**Arquivos:**
- **Criar** `.github/workflows/ci.yml`. É só o arquivo: nada é enviado ao GitHub.
- **Modificar:** `AGENTS.md` (tabela de comandos reais), `docs/02-stack.md` (versões instaladas), `docs/11-ambiente-e-deploy.md` (portas, Compose e passo a passo local), `docs/pendencias.md`, `progress.md`.

**O `ci.yml`:**
- gatilhos: `pull_request` e `push` em `main`;
- job único: Node 24, pnpm 10.33.2, `pnpm install --frozen-lockfile`, serviço `postgres:17-alpine` e `pnpm turbo run lint typecheck test build --filter=...[origin/main]`, mais o `pnpm audit --audit-level high`;
- sem segredos no YAML (os testes usam o banco do serviço do CI);
- nenhum job de deploy.

**Passos:**
- [ ] Validar o YAML com `actionlint`, se estiver disponível; senão, registrar como não validado.
- [ ] Rodar na raiz: `pnpm turbo run lint typecheck test build` → verde. Registrar a contagem de testes.
- [ ] Atualizar os docs e o `progress.md`:
  - o que foi implementado e validado;
  - o que **não** foi validado (por exemplo: CI no GitHub real, Clerk de produção, 2FA testado com um segundo fator real, se não for possível);
  - a justificativa de cada dependência;
  - os desvios (D4 e D5).
- [ ] Commit: `docs: comandos, versões e registro da fase 0`.
- [ ] Revisão final do branch (subagent-driven).

## Ordem e dependências

```text
A ─► B ─► C ─► D ─► E ─► F ─┐
          └──────► G ───────┴─► H ─► I
```

G (design system) depende só de A e pode correr em paralelo com C–F.

## Riscos

| Risco | Mitigação |
| --- | --- |
| Incompatibilidade entre versões novas (Vite 8 × Vitest 5, Prisma 7 × TS 6) | Descer para a versão anterior que respeite as 2 semanas e registrar; nunca `--force` |
| A instância de desenvolvimento do Clerk não exige 2FA como esperado | Conferir com `get_instance_config` antes de entrar; senão, registrar como pendência e não marcar o 2FA como validado |
| Porta 55432 ou 5280 ocupada | Trocar no `.env`/Compose e registrar |
| Teste de concorrência do outbox instável | Contador por id e laço de repetição; o teste repete 5 vezes no CI antes de ser aceito |
| Dados reais no ambiente local | Só os e-mails de quem testa; nenhum lead nem base real |

## Reversão

- **Cada tarefa é um commit:** `git revert <commit>` desfaz isoladamente.
- **Banco local:** `pnpm db:down` e remover o volume `crm_pg`, **com autorização**, porque apaga dados locais.
- **Clerk dev:** a instância pode ser apagada no painel do Clerk. Nada de produção é tocado.

## Pedido original do usuário (02/12/2026)

> "COM SUBAGENTS E JÁ TO SETANDO A STACK PARA VOCÊ […] OQUE FALTAR E ACHAR PERTINENTE USE O /grill-me e faça perguntas e recomendações dentro das stacks, sempre pesando em /security-best-practices segurança" · "Aprovo o ADR"
