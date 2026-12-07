# 10 — Testes e qualidade

Tipos de teste, ferramentas, os casos que mais machucam se quebrarem e a definição de pronto. Ferramentas DEFINIDAS no ADR: **Vitest** (unitário e integração com PostgreSQL local) e **BrowserOS neo** (E2E e validação no navegador). **Playwright não é usado.** Tudo **planejado**: nenhum teste existe ainda.

## Comandos

`[PENDENTE: definido na T0.2]`. O esperado, na raiz do monorepo e via Turbo:

| Ação | Comando |
| --- | --- |
| Typecheck | `[PENDENTE: T0.2]` |
| Lint | `[PENDENTE: T0.2]` |
| Testes unitários + teste de arquitetura | `[PENDENTE: T0.2]` |
| Testes de integração (PostgreSQL local no Docker) | `[PENDENTE: T0.2]` |
| Build | `[PENDENTE: T0.2]` |

**Portão (DEFINIDO pelo controlador, plano 004):** `pnpm verificar`, que roda `pnpm turbo run lint typecheck test build check:bundle`. O `check:bundle` (`apps/crm/scripts/verificar-bundle.mjs`, rótulo `bundle_sem_phosphor_e_sem_work_sans`) falha se o `dist` do CRM citar Phosphor ou Work Sans, ou se faltar o `.woff2` da Geist. O CI usa o mesmo comando.

Quando existirem, os comandos entram aqui, no `../AGENTS.md` e em [11](11-ambiente-e-deploy.md).

## Ciclo de cada tarefa (plano mestre)

Cada tarefa do plano mestre lista os testes de aceitação pelo nome. O ciclo é sempre:

1. escrever os testes com **exatamente os nomes do plano**;
2. rodar → **FALHA**;
3. implementar;
4. rodar → **PASSA**;
5. registrar no `../progress.md`.

Mudar um nome ou uma regra de teste do plano mestre exige registrar a mudança no plano da fase.

## Tipos de teste

### 1. Unitários (Vitest)

- Domínio e casos de uso, **sem banco**: repositórios em memória, `Relogio` fixo, adaptadores de teste.
- Cobrem regras, transições, permissões, cálculos (prazo útil, nota do afiliado, comissão) e os erros com código.
- Rodam rápido e em qualquer máquina.

### 2. Integração (Vitest + PostgreSQL local no Docker)

- Repositórios Prisma, `UnidadeDeTrabalho`, outbox e as transações que importam. Exemplos do plano:
  - outbox (T0.3): `evento_some_junto_com_rollback`, `evento_processado_uma_vez`, `falha_com_backoff`, `sem_fire_and_forget`;
  - `ReceberLead` (T1.4): lead + atribuição + tarefa + histórico + outbox na mesma transação.
- **Banco de teste descartável**, com migrations aplicadas do zero. Nunca o Neon de homologação ou produção, nunca o banco do Sistema Comercial ou do site.

### 3. Teste de arquitetura (T0.2)

- `arquitetura.respeita-dependencias` falha se (a) `dominio` importa algo fora do próprio domínio ou do kernel; (b) `casos-de-uso` importa `adaptadores`; (c) um módulo importa as camadas internas de outro.
- Precisa **falhar primeiro** contra uma violação proposital e depois passar.
- Faz parte do comando de teste padrão. Nenhuma tarefa fica pronta com ele vermelho.

### 4. Contratos

- Os schemas de `packages/contracts` têm testes de aceitar e rejeitar.
- O contrato da porta pública é o mesmo que o Site Mosaico usa (T1.10). Mudou o contrato → atualizar os testes dos dois lados juntos.

### 5. Frontend

- Componentes e regras de UI com Vitest. Testing Library como no Site-Mosaico: `[PENDENTE: decidir na T0.5]`.
- Testes da T0.5: `contraste_AA_dos_tokens`, `nenhuma_cor_proibida`, `foco_visivel_em_todos_os_botoes`.
- Teste comportamento pelo que a pessoa percebe (papéis, rótulos, textos), não por detalhes internos.

### 6. E2E e validação no navegador: BrowserOS neo

Padrão do workspace (memória do usuário, 25/11/2026): **BrowserOS neo via MCP** (`http://127.0.0.1:9010/mcp`, servidor `browseros-neo`). **Não use Playwright.**

- **Largura:** `Emulation.setDeviceMetricsOverride`. **Movimento:** `Emulation.setEmulatedMedia` (`prefers-reduced-motion`: `no-preference` ou `reduce`; o Mac do usuário reporta "reduzir movimento").
- Matriz de larguras e critérios em [08](08-acessibilidade-e-responsividade.md).
- Roteiros já previstos no plano mestre:

| Tarefa | Roteiro |
| --- | --- |
| T0.5 | Casca do CRM em 1280, 1440 e 768 |
| T1.7 | Criar a chave → tentar ativar sem responsável (bloqueado) → ativar → enviar lead de teste → lead na fila certa, com dono e prazo → mover etapa → concluir a tarefa criando a próxima (1280 e 1440) |
| T1.9 | Tela do painel inicial |
| T1.10 | "Quero indicar" da Canella → lead `AFILIADO` morno com a frente; `/para-empresas/geracao-de-leads` → lead `EMPRESA` com o serviço |
| T2.4, T2.5 | Telas e painel de afiliados |
| T3.4 | Três contas de teste (níveis 1, 2 e 3): cada uma vê exatamente o seu nível e nada de outra conta |
| T4.5 | Mensagem simulada → triagem do bot → atendente da fila com a ficha ao lado |
| T5.2 | Dois hosts locais de teste para o publicador |
| T6.4, T7.5 | Painéis de marketing e de dinheiro; validação final do produto |

**Cuidados no navegador do usuário:**
- nunca limpar todos os cookies nem ler o `document.cookie` inteiro;
- só dados e contas de teste (Clerk de desenvolvimento); nunca dados reais;
- fechar as abas abertas ao terminar.

### 7. Integrações externas

- Testes usam os **adaptadores de teste identificados** (em memória ou determinísticos): Z-API, Meta, Clerk, Resend, Turnstile, `ModeloIA`, `SistemaComercial`.
- Nenhum teste chama serviço externo de produção nem envia mensagem real.
- Em modo operacional, sem credencial, o adaptador falha de forma segura; nunca vira mock silencioso.

## Dados de teste

- Seeds só com `[PENDENTE]` e exemplos marcados `EXEMPLO FICTÍCIO` (desligados quando forem regras, como os critérios de avaliação da T2.1).
- Nenhum preço, comissão, prazo, contato, CNPJ ou número real. Nenhuma base de contatos real.
- Contas `PARCEIRO` do seed usam só os nomes de `../../docs/ECOSSISTEMA.md`; o resto fica `[PENDENTE]`.

## Foco de revisão (plano mestre)

Os cinco casos que o spec implica e que mais machucam se quebrarem. Cada revisão de tarefa e a revisão final do branch conferem estes testes.

| # | Caso | Esperado | Teste em |
| --- | --- | --- | --- |
| 1 | Parceiro A pede um lead ou métrica do parceiro B (trocando o id) | "Não encontrado", sem revelar que existe | T3.2 |
| 2 | Clique duplo, reenvio, ou o mesmo telefone em duas jornadas | Um lead na mesma jornada e conta, com o reenvio no histórico; em jornadas diferentes, dois registros com o aviso "possível mesmo contato" | T1.4 |
| 3 | Lead chega às 22h de sábado, ou ninguém da fila está disponível | Lead aceito, nunca recusado; vai para a `FilaReserva` se ninguém estiver disponível; prazo começa no próximo expediente | T1.5 |
| 4 | Alguém pergunta ao bot "quanto eu ganho de comissão?" fora da base | O bot não responde com número, passa ao humano e registra a pergunta | T4.4 |
| 5 | Parceiro de nível 1 recebe aviso de lead novo por e-mail ou WhatsApp | O aviso não traz nome, telefone nem e-mail do lead | T3.5 e T4.6 |

## Revisões

- **Por outro subagente**, a cada tarefa: quem implementa não revisa o próprio trabalho ([12](12-fluxo-de-trabalho.md)).
- **`revisor-seguranca`**: dados, autenticação, perfis, portal, webhooks, integrações, infra e dependências.
- **`guardiao-da-marca`** (workspace): toda UI e todo texto visível ao público (portal, bot, e-mails, WhatsApp, landings).
- **Revisão final do branch** ao fechar cada fase.

## Definição de pronto

### Tarefa

- [ ] Testes de aceitação do plano escritos antes, vistos falhando e agora passando
- [ ] Typecheck, lint, testes (com o de arquitetura) e build verdes
- [ ] Validação no BrowserOS neo quando houver tela, nas larguras do plano
- [ ] Revisão por outro subagente aprovada, com as correções aplicadas
- [ ] `revisor-seguranca` e `guardiao-da-marca` quando aplicáveis
- [ ] `../progress.md` atualizado com o implementado, o validado e **o que não foi validado**
- [ ] Pendências novas em [pendencias.md](pendencias.md)

### Fase

Pronta = **funcionando em local/homologação com dados de teste** (spec §10, item 6). Ir para produção é um passo separado, que exige o aceite LGPD aprovado, a hospedagem, o domínio e o anti-robô, cada um com autorização expressa ([11](11-ambiente-e-deploy.md)).
