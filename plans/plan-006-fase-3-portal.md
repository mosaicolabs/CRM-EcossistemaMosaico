# Plano 006 — Fase 3: Portal do parceiro

Criado em 2026-12-07 (Opus 5.5). Status: **APROVADO em 07/12/2026**. Decisões D1 a D20 fechadas com o usuário em 07/12/2026 (rodadas P1 a P7 abaixo). Execução prevista numa sessão nova, com Sonnet em esforço alto, no branch `fase-3-portal` (ainda não criado).

> **Numeração:** o plano mestre pede `plan-005-fase-3-portal.md`; o número 005 já é a Fase 2. Este é o 006. Os nomes, as regras e os testes da Fase 3 do mestre (T3.1 a T3.5) continuam sendo o contrato: os nomes dos testes obrigatórios estão aqui sem mudança.
>
> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (DEFINIDO no `CLAUDE.md`). Um subagente por tarefa, revisão entre tarefas e revisão final do branch (Opus). Passos com caixas `- [ ]`. Antes de API nova, carregue `security-best-practices`; antes de tela, a skill `shadcn`; ao fim de cada tarefa de tela, `web-design-guidelines` nos arquivos alterados. Clerk, Express, TanStack e Resend pelo Context7 antes de usar uma API.

**Goal:** uma empresa parceira (ex.: Canella & Santos) entra no portal com o login da empresa, liberado pelo CEO no CRM, e vê só os dados dela no nível liberado: números (nível 1), a lista dos leads entregues (nível 2) ou a lista com atualização de etapa e venda com valor (nível 3), além de avisos no portal e por e-mail cortados pelo nível.

**Architecture:** a mesma API, com um prefixo novo `/api/portal/v1` e uma autenticação própria, que valida o token num **segundo app Clerk** (só o do portal) e resolve a `ContaPortal` no banco do CRM a cada requisição. O `acesso` ganha as contas de portal; o módulo novo `parceiros` tem a `PoliticaPortal` e as rotas do portal e lê só pelas interfaces públicas do `atendimento`, do `catalogo` e do `painel`; o `atendimento` ganha a entrega e o controle da etapa; o módulo novo `vendas` (mínimo) registra a venda do portal; o `notificacoes` ganha os canais `PORTAL` e `EMAIL` (porta de e-mail com adaptador falso e adaptador Resend desligado). O front é o app novo `apps/portal`, que não importa código do `apps/crm`.

**Tech Stack:** o que já está instalado. API: Node 24, Express 5, Prisma 7, Zod 4, pino, pg-boss, `@clerk/express`. Portal: React 19, Vite 8, Tailwind 4, componentes do `packages/ui` (shadcn), Lucide, `@clerk/react`, TanStack Query, React Router, Axios, com as mesmas versões do `apps/crm`. **Nenhum pacote novo:** o adaptador Resend usa o `fetch` do Node contra `https://api.resend.com/emails`; a Work Sans vem dos arquivos de `../marca/fontes/Work_Sans/` por `@font-face`.

**Spec:** `docs/spec.md` §6.1 (Portal), §6.3 (dono do lead de comprador), §6.6 (parceiros e portal), §6.9 (regra de ouro da venda), §6.10 (notificações), §9 item 5 (um login por empresa); `plans/plan-001-plano-mestre.md`, Fase 3 (T3.1 a T3.5) e Foco de revisão nº 1 e nº 5; `docs/adr-001-stack.md` §1 a §3; `docs/03-arquitetura.md` (módulos `parceiros` e `vendas`, "CRM × portal: dois apps"); `docs/pendencias.md` (Clerk do portal, m6, cache de e-mail do Clerk).

- **Agente responsável:** `arquiteto` coordena. `backend-dados`: Tarefas A a D. `frontend-crm`: E, F e G. `arquiteto` + `qa`: H.
- **Apoio:** `revisor-seguranca` em A, B, C, D e F (autenticação, isolamento, dados pessoais); `guardiao-da-marca` em D (modelos de e-mail), E, F e G; `qa` no BrowserOS neo em E a H.

## Pré-requisitos

1. `main` em `f16f385` ou depois (Fase 2 mergeada pelo PR #4). Branch `fase-3-portal` criado a partir dela na sessão de execução.
2. **Ações externas, cada uma com autorização expressa do usuário na sessão de execução** (nada foi criado ao escrever este plano):
   - **X1.** Criar no Clerk um **app novo só para o portal**, apenas a instância de desenvolvimento: cadastro restrito (só convite), login por e-mail + senha, **sem 2FA** (D3), sem login social, localização pt-BR. Registrar app e instância em `docs/pendencias.md` §6, como foi feito com o app do CRM.
   - **X2.** O usuário coloca no `.env` as chaves do app do portal e acrescenta ao `.env.example` só os nomes (agentes não leem nem editam o `.env`; ver "Variáveis novas").
   - **X3.** Criar as três contas de teste pelo fluxo de convite do próprio CRM (Tarefa H), com e-mails `+clerk_test` (código de verificação de teste do Clerk, sem caixa postal real).
   - **Fora desta fase:** conta Resend, domínio verificado, DNS de `portal.mosaicovende.com.br`, instância de produção do Clerk e deploy.
3. Ambiente Docker de pé (`pnpm dev:up`), com a saída HTTPS dos containers conferida antes de validar no navegador (`docs/pendencias.md`, incidente de 07/12/2026).

## Regras de produto (inegociáveis nesta fase)

- **Isolamento:** toda leitura e escrita do portal é filtrada no servidor pela `contaId` da sessão. Lead, métrica, etapa ou venda de outra conta responde `NAO_ENCONTRADO`, igual a um id que não existe.
- **Papel e escopo vêm do CRM:** a sessão do portal é `{contaPortalId, contaId, nivel}` lida do banco a cada requisição. O nível é o `Conta.nivelPortal` atual do catálogo; nada vem do token, do Clerk nem do navegador.
- **Espaços separados:** token do portal não passa em `/api/crm/v1`, e token do CRM não passa em `/api/portal/v1`. O `apps/portal` não importa nada do `apps/crm`.
- **Nível 1 sem dado pessoal:** nenhuma resposta, aviso ou e-mail para conta de nível 1 leva nome, telefone, e-mail ou respostas do formulário de lead.
- **Venda:** só existe com registro explícito. No portal, só o nível 3 registra, e só com valor. Proposta não é venda.
- **Nada de disparo em massa** e nenhum envio real de e-mail nesta fase: o provedor padrão é o adaptador falso; o Resend fica desligado por configuração até a conta e o domínio serem autorizados.
- **Selo Ativo/Passivo** nunca aparece no portal. O aviso "possível mesmo contato" também não (pendência m6).
- **Não inventar:** textos de e-mail e de tela sem copy aprovada viram `[PENDENTE]`; acessos das landings ficam `[PENDENTE: chega com a Fase 5]`; gasto e custo por lead/venda ficam fora (Fase 6).

## Decisões

| # | Decisão | Etiqueta |
| --- | --- | --- |
| D1 | **App Clerk separado para o portal** (P1). A API verifica o token do portal com uma segunda instância do adaptador `IdentidadeClerk` (chave secreta e origens próprias) e convida pelo cliente Clerk do portal | DEFINIDO |
| D2 | **Mesma API, prefixo `/api/portal/v1`** com middleware `autenticarPortal`, CORS próprio (`CRM_PORTAL_ORIGENS_PERMITIDAS`) e o mesmo limite por IP do CRM. As rotas do CRM não mudam (caminho A do desenho) | DEFINIDO (desenho aprovado) |
| D3 | **Portal sem 2FA nesta fase** (P2): só convite e senha forte (política do Clerk). 2FA do portal vira PENDENTE para a produção | DEFINIDO |
| D4 | **`ContaPortal` no `acesso`:** `{id, contaId (único), email, idExterno?, estado}`, com `estado` ∈ `CONVIDADA` \| `ATIVA` \| `BLOQUEADA`. Uma por `Conta PARCEIRO`. A auditoria registra a conta, não a pessoa (spec §9 item 5) | RECOMENDADO (docs/03) |
| D5 | **Ciclo:** o CEO convida (e-mail da empresa) → `CONVIDADA` + convite no Clerk do portal pelo outbox → primeiro login com o mesmo e-mail verificado vincula o `idExterno` e passa a `ATIVA` → o CEO bloqueia (`BLOQUEADA` + revogação das sessões pelo outbox) ou libera de novo (`ATIVA`). Convidar exige conta `PARCEIRO` com `nivelPortal` definido | RECOMENDADO |
| D6 | **Quem gerencia:** capacidade nova `portal.gerenciar`, **só do CEO** (P5). O nível continua sendo escolhido pelo CEO em Configuração › Contas | DEFINIDO |
| D7 | **Módulo novo `parceiros`** (sem schema próprio nesta fase): `PoliticaPortal` e rotas do portal. Lê leads pelo `atendimento`, landings pelo `catalogo`, números pelo `painel`, sempre pelo `index.ts` deles | RECOMENDADO (docs/03) |
| D8 | **O que o portal vê** (P4): os **números** contam todos os leads da conta (inclusive os que a Mosaico ainda qualifica); a **lista** com dado pessoal (níveis 2 e 3) mostra **só os leads entregues** | DEFINIDO |
| D9 | **Entrega** (`atendimento`): `Entrega.entregar(leadId, ator, {acompanharEm})` grava `entregueEm` e `entreguePorId`, troca a tarefa aberta por uma `ACOMPANHAMENTO` com o vencimento informado e emite `LeadEntregue`. Só lead `COMPRADOR_PARCEIRO`, aberto e ainda não entregue. Quem pode: quem pode mexer no lead (`podeMexerNoLead`) | RECOMENDADO (spec §6.3) |
| D10 | **Controle da etapa:** depois da entrega, se o nível **atual** da conta é `3_STATUS`, só o parceiro move (atendente recebe `SEM_PERMISSAO` com motivo `LEAD_COM_PARCEIRO`) e o gestor (CEO ou gestor de parceiro da carteira) corrige com motivo obrigatório e auditado. Nos níveis 1 e 2, a Mosaico continua movendo. O controle é calculado na hora pelo nível atual: rebaixar a conta devolve o controle à Mosaico | RECOMENDADO |
| D11 | **"Vendeu" no portal** (P6): mover para uma etapa `GANHO` exige `valorCentavos` (inteiro > 0, BRL) e cria a `Venda` origem `PORTAL` na mesma transação, emitindo `VendaRegistrada`. Mover para `PERDIDO` exige motivo. O parceiro não reabre lead encerrado. A correção do gestor que tira o lead de `GANHO` cancela a venda, com o mesmo motivo auditado | DEFINIDO |
| D12 | **Módulo novo `vendas`** (schema `vendas`), mínimo: `Venda {id, origem, leadId, contaId, valorCentavos, registradaPor, registradaEm, canceladaEm?, motivoCancelamento?}`; `origem` ∈ `PORTAL` \| `GESTOR` \| `CONTRATO_SERVICO` \| `SISTEMA_COMERCIAL` (só `PORTAL` é criada nesta fase). Comissões e venda unificada ficam na Fase 7 | RECOMENDADO (docs/03: vendas nas Fases 3 e 7) |
| D13 | **Painel do portal:** o `painel` ganha `PainelDoPortal` com funil por período, campanha e nicho (reaproveita a visão `painel.funil` com escopo `CONTAS [contaId]`), a visão nova `painel.landings_conta` (Tarefa B) e a visão nova `painel.vendas_conta` (do schema `vendas`, Tarefa C) (landings ativas do catálogo, acessos `null`). Sem dado pessoal | RECOMENDADO (mestre T3.4) |
| D14 | **Avisos ao parceiro** (`notificacoes`): tabela própria `aviso_portal` (destinatário `contaPortalId`; não mistura com o `aviso` interno). Gatilhos: `LeadRecebido` de `COMPRADOR_PARCEIRO` ("lead novo", sem dado pessoal em nenhum nível, link para o início) e `LeadEntregue` (níveis 2 e 3: link para `/leads/<id>`, só o id; nível 1: sem dado e link para o início). Só para conta de portal `ATIVA` | RECOMENDADO (spec §6.10) |
| D15 | **E-mail** (P3: "adaptador Resend já"): porta `EnvioDeEmail.enviar({para, assunto, texto, html})`; adaptadores `EmailFalso` (padrão; grava só ids em memória/log) e `EmailResend` (`fetch` com timeout de 10 s, sem dependência nova), escolhidos por `CRM_EMAIL_PROVEDOR` (`falso` \| `resend`). Em `resend`, a API recusa subir sem chave e remetente e recusa enviar modelo não revisado pela marca | DEFINIDO |
| D16 | **Modelos versionados:** tabela `notificacoes.modelo_mensagem {chave, versao, canal, nivel?, assunto, corpo, revisadoPelaMarcaEm?}`; versão nova a cada mudança. O seed traz a versão 1 com texto `[PENDENTE]` e `revisadoPelaMarcaEm = null`. Envio idempotente por `envio_email (eventoId, contaPortalId)` único, com estado `PENDENTE` \| `ENVIADO`; uma falha lança e o outbox repete | RECOMENDADO (mestre T3.5) |
| D17 | **App `apps/portal`:** Vite + React, porta `127.0.0.1:5281`, serviço `portal` no Compose. **Work Sans** (regra 9 do `AGENTS.md`: a Geist é só do CRM), Lucide, tokens e componentes do `packages/ui` sem o `fontes.css` da Geist. `noindex`, CSP e `frame-ancestors 'none'`. Avisos por consulta a cada 60 s (sem WebSocket no portal) | RECOMENDADO |
| D18 | **Telas do portal:** Início (números do período), Funil, Leads e Lead (níveis 2 e 3; ações só no 3), Vendas, Landings (vazia até a Fase 5) e Avisos. Sem gasto/custo (Fase 6) nem orgânico | RECOMENDADO (spec §6.6) |
| D19 | **Contas de teste** (P7): **parceiros reais em dev**, Canella & Santos no nível 1, AVENOS no 2 e Free Automóveis no 3, com leads **EXEMPLO FICTÍCIO** criados pela CLI `semear-demo-portal` (recusa rodar com `NODE_ENV=production`) e logins `+clerk_test` | DEFINIDO |
| D20 | **Domínio** `portal.mosaicovende.com.br`: só planejado. Local em `http://127.0.0.1:5281` | DEFINIDO (ADR) |

## Perguntas para o usuário (respondidas em 07/12/2026)

- **P1.** App Clerk do portal → **separado** (D1).
- **P2.** 2FA no portal → **sem 2FA agora** (D3).
- **P3.** E-mail na T3.5 → **porta + adaptador Resend já, desligado** (D15).
- **P4.** O que o portal lista → **números de todos; lista só dos entregues** (D8).
- **P5.** Quem libera e bloqueia → **só o CEO** (D6).
- **P6.** "Vendeu" → **etapa Ganho exige valor** (D11).
- **P7.** Contas de teste → **parceiros reais em dev** (D19).
- **Desenho:** caminho A (mesma API, `/api/portal/v1`) aprovado.

### Approaches considerados para a API do portal

| Caminho | Como | Por que sim / por que não |
| --- | --- | --- |
| **A (escolhido)** | Mesma API, prefixo `/api/portal/v1` com autenticação própria no app Clerk do portal | Monólito modular do ADR, um deploy; a separação vem do emissor do token e da tabela de contas de portal |
| B | Serviço separado só para o portal | Duplica deploy e monitoramento; contraria o ADR. Descartado |
| C | Rotas do portal dentro de `/api/crm` com marca de perfil | Mistura os espaços que o spec manda separar. Descartado |

## Variáveis novas (só os nomes; o usuário cria no `.env` e no `.env.example`)

| Nome | Quem lê | Observação |
| --- | --- | --- |
| `CRM_PORTAL_CLERK_SECRET_KEY` | api | Segredo do app Clerk do portal. Sem ela, `/api/portal/v1` responde 503 `INDISPONIVEL` e o resto da API sobe |
| `CRM_PORTAL_ORIGENS_PERMITIDAS` | api | CORS de `/api/portal/v1` e `azp` do token do portal. Local: `http://127.0.0.1:5281` |
| `CRM_PORTAL_URL_PUBLICA` | api | Base dos links nos e-mails. Local: `http://127.0.0.1:5281` |
| `VITE_PORTAL_CLERK_PUBLISHABLE_KEY` | portal | Chave publicável do app do portal (o envDir é a raiz, por isso o nome próprio) |
| `VITE_PORTAL_API_URL` | portal | URL da API |
| `CRM_EMAIL_PROVEDOR` | api, worker | `falso` (padrão) ou `resend` |
| `RESEND_API_KEY`, `CRM_EMAIL_REMETENTE` | worker | Obrigatórias só com `CRM_EMAIL_PROVEDOR=resend`. Remetente `[PENDENTE]` |

## Global Constraints

- Docker local apenas (`crm-operacao-mosaico`: db `127.0.0.1:55432`, api `3333`, worker, crm `5280`, **portal `5281`**). Sem servidor de preview, VPS ou deploy.
- Validação de tela no **BrowserOS neo**, nunca Playwright; 1280, 1440 e 390 px no portal (parceiro pode usar celular). Nunca limpar todos os cookies nem ler o `document.cookie` inteiro.
- Arquitetura Limpa: `dominio` não importa banco, HTTP, Clerk nem e-mail; `parceiros` e `vendas` falam com os outros só pelo `index.ts` deles ou por evento; o teste de arquitetura (`apps/api/test/arquitetura/respeita-dependencias.test.ts` e `.dependency-cruiser.cjs`) cobre os dois módulos novos e a regra "`apps/portal` não importa `apps/crm`"; o `painel` lê só visões do schema `painel`.
- Dado pessoal (nome, telefone, e-mail do lead, respostas, motivo de perda, e-mail da conta de portal) nunca em log, URL, evento, toast, auditoria técnica ou `VITE_*`. Eventos só com ids, enums e valores numéricos.
- Erros com código estável e `requestId`; todo `CONFLITO` novo com `motivo` em `MOTIVOS_ERRO` e mensagem no catálogo do CRM e do portal (`todo_motivo_tem_mensagem` vale para os dois apps).
- Migrations só aditivas: colunas novas no `atendimento.lead` e no `atendimento.movimento_lead`, tabelas novas em `acesso`, `notificacoes` e no schema novo `vendas`, visões novas em `painel`.
- Não inventar dado: textos sem aprovação viram `[PENDENTE]`; leads de demonstração marcados `EXEMPLO FICTÍCIO`, com telefones fictícios (`+55 11 90000-00NN`) e e-mails `@example.com`.
- Sem dependência nova. Se uma for necessária, justificar no `progress.md` antes.
- Um commit por tarefa no branch `fase-3-portal`; push e PR só com autorização. Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` (ou o modelo da sessão de execução).
- Gate: `pnpm verificar` (lint, typecheck, test, build e `check:bundle`, que passa a conferir também o `apps/portal`) verde, mais `pnpm audit --audit-level high` no fechamento.

## Review Focus

1. **Parceiro A pede lead, métrica, etapa ou venda do parceiro B** trocando o id na URL ou no corpo (Foco de revisão nº 1 do mestre). Esperado: `NAO_ENCONTRADO`, com o mesmo corpo de um id inexistente. Testes na Tarefa B (`parceiro_A_pedindo_lead_de_B_recebe_nao_encontrado`, `parceiro_A_pedindo_metrica_de_B_recebe_nao_encontrado`) e na C (`parceiro_A_movendo_lead_de_B_recebe_nao_encontrado`).
2. **Token trocado de espaço ou conta bloqueada no meio da sessão:** token do portal em `/api/crm/v1`, token do CRM em `/api/portal/v1`, conta bloqueada com token ainda válido. Esperado: 401 nos dois primeiros e 403 `SEM_PERMISSAO` já na requisição seguinte ao bloqueio. Testes na Tarefa A (`sessao_portal_nao_acessa_rotas_do_crm`, `sessao_crm_nao_acessa_rotas_do_portal`, `conta_bloqueada_negada_mesmo_com_login_valido`).
3. **Nível muda depois da entrega** (3 → 2 ou 2 → 1). Esperado: a próxima resposta já sai cortada pelo nível novo (nível 1 sem dado pessoal), e no rebaixamento de 3 o controle da etapa volta à Mosaico. Testes na Tarefa B (`rebaixar_nivel_corta_dados_na_hora`) e na C (`rebaixar_de_nivel3_devolve_controle_a_mosaico`).
4. **Clique duplo em "Vendeu", lead não entregue ou já encerrado.** Esperado: uma venda só; o segundo pedido cai em `CONFLITO` `LEAD_JA_NA_ETAPA`; lead não entregue responde `NAO_ENCONTRADO` para o parceiro; encerrado não reabre pelo portal. Testes na Tarefa C (`vendeu_duas_vezes_gera_uma_venda`, `parceiro_nao_ve_lead_nao_entregue`, `parceiro_nao_reabre_lead_encerrado`).
5. **Parceiro de nível 1 recebe aviso de lead novo ou entregue por e-mail ou no portal** (Foco de revisão nº 5 do mestre). Esperado: sem nome, telefone, e-mail ou respostas do lead, e sem dado nenhum na URL do link. Testes na Tarefa D (`email_nivel1_sem_nome_telefone_email`, `email_nivel2e3_com_link_para_portal_sem_dado_no_url`, `aviso_portal_nivel1_sem_dado_pessoal`).

---

## Tarefa A — Contas de portal e autenticação do portal (T3.1)

**Files:**
- Modify: `packages/database/prisma/schema.prisma` (schema `acesso`: `ContaPortal`, enum `EstadoContaPortal`); Create: migration `packages/database/prisma/migrations/<data>_acesso_contas_portal/` (único em `contaId`, único em `idExterno` não nulo, único em `email` normalizado)
- Create: `apps/api/src/modules/acesso/dominio/conta-portal.ts`, `apps/api/src/modules/acesso/casos-de-uso/contas-portal.ts`, `apps/api/src/modules/acesso/adaptadores/repositorio-contas-portal-prisma.ts`, `apps/api/src/modules/acesso/entrada/rotas-contas-portal.ts`, `apps/api/src/modules/acesso/testes/repositorio-contas-portal-memoria.ts`
- Modify: `apps/api/src/modules/acesso/dominio/capacidades.ts` (`portal.gerenciar` só no CEO), `apps/api/src/modules/acesso/casos-de-uso/portas.ts`, `apps/api/src/modules/acesso/casos-de-uso/manipuladores.ts` (convite e revogação no Clerk do portal), `apps/api/src/modules/acesso/index.ts`
- Create: `apps/api/src/http/middlewares/autenticacao-portal.ts`; Modify: `apps/api/src/http/app.ts` (monta `/api/portal/v1` antes do CORS do CRM, com CORS, JSON e limite próprios), `apps/api/src/http/config.ts` (variáveis do portal), `apps/api/src/composicao.ts`, `apps/api/src/server.ts`, `apps/api/src/worker.ts`
- Create: `packages/contracts/src/portal.ts` (contratos de sessão e de contas de portal); Modify: `packages/contracts/src/index.ts`, `packages/contracts/src/erros.ts`
- Test: `apps/api/test/acesso/contas-portal.test.ts`, `apps/api/test/acesso/contas-portal.integracao.test.ts`, `apps/api/test/http/autenticacao-portal.test.ts`, `apps/api/test/acesso/capacidades.test.ts`

**Interfaces:**
- Consumes: `Conta` e `contaTemPortal` do `catalogo` (pela porta `ContasParaPortal.buscar(contaId, tx?) -> {id, tipo, nivelPortal} | null`, ligada na composição); `IdentidadeClerk` (segunda instância, D1); `Auditoria`, `Outbox`, `UnidadeDeTrabalho`.
- Produces:
  - `type NivelPortal = "1_AGREGADO" | "2_LISTA" | "3_STATUS"` (reexporta o do `catalogo`);
  - `interface SessaoPortal { contaPortalId: Id; contaId: Id; nivel: NivelPortal }`;
  - `Portal.sessao({idExterno, emailVerificado, requestId}) -> Resultado<SessaoPortal>` (`SEM_SESSAO` ou `SEM_PERMISSAO` no lugar de `NEGADO`) — classe `ObterSessaoPortal`;
  - `Portal.convidar({contaId, email, ator, requestId}) -> Resultado<ContaPortal>`, `Portal.liberar(contaId, admin)`, `Portal.bloquear(contaId, admin)` — classes `ConvidarContaPortal`, `LiberarContaPortal`, `BloquearContaPortal`, com `admin: {ator: Usuario; requestId: string}`;
  - `ListarContasPortal.executar(ator) -> {contaId, estado, emailMascarado}[]` (e-mail mascarado `c***@d***.com.br`);
  - eventos `ContaPortalConvidada {contaPortalId}` e `ContaPortalBloqueada {contaPortalId}` (só ids);
  - middleware `autenticarPortal({identidade, obterSessao}) -> RequestHandler`, que grava `res.locals["sessaoPortal"]`;
  - rotas CRM `GET/POST /api/crm/v1/contas-portal`, `POST /api/crm/v1/contas-portal/:contaId/liberar` e `/bloquear` (exigem `portal.gerenciar`).

- [ ] **Passo 1: testes que falham** (casos de uso com repositórios em memória; middleware com verificador falso):
  - `conta_bloqueada_negada_mesmo_com_login_valido`: conta `BLOQUEADA` com `idExterno` vinculado → `Portal.sessao` devolve `SEM_PERMISSAO`; depois de `liberar`, devolve a sessão.
  - `conta_interna_nao_pode_ter_portal`: `convidar` para conta `INTERNA` → `VALIDACAO` (`campo: "contaId"`); conta `PARCEIRO` com `nivelPortal = null` → `CONFLITO` motivo `CONTA_SEM_NIVEL_PORTAL`.
  - `nivel_vem_do_crm_nao_do_token`: o verificador falso devolve claims com `nivel: "3_STATUS"` e `contaId` de outra conta; a sessão sai com a `contaId` e o `nivelPortal` do catálogo (`1_AGREGADO`). Trocar o nível no catálogo muda a sessão na chamada seguinte.
  - `sessao_portal_nao_acessa_rotas_do_crm`: token aceito só pelo verificador do portal → `GET /api/crm/v1/eu` = 401 `SEM_SESSAO`.
  - `sessao_crm_nao_acessa_rotas_do_portal`: token aceito só pelo verificador do CRM → `GET /api/portal/v1/sessao` = 401.
  - `primeiro_login_vincula_pelo_email_verificado`: `CONVIDADA` + e-mail verificado igual → `ATIVA` com `idExterno`; e-mail não verificado ou diferente → `SEM_PERMISSAO`, sem vincular.
  - `so_ceo_gerencia_contas_portal`: `GESTOR_PARCEIRO`, `GESTOR_AFILIADOS` e `ATENDENTE` → `SEM_PERMISSAO` nas três rotas.
  - `convidar_duas_vezes_da_conflito`: segunda chamada para a mesma conta → `CONFLITO` `CONTA_PORTAL_JA_EXISTE`; o outbox tem um `ContaPortalConvidada`.
  - `bloquear_revoga_sessoes_pelo_outbox`: o manipulador de `ContaPortalBloqueada` chama `revogarSessoes(idExterno)` no Clerk **do portal** (espião), nunca no do CRM.
  - `auditoria_registra_conta_nao_pessoa`: liberar e bloquear gravam `alvoTipo: "ContaPortal"` e `alvoId`; nenhum metadado com o e-mail.
  - `portal_sem_chave_responde_indisponivel`: sem `CRM_PORTAL_CLERK_SECRET_KEY`, `/api/portal/v1/*` = 503 `INDISPONIVEL` e `/api/crm/v1/saude` = 200.
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/api test -- contas-portal autenticacao-portal capacidades` e conferir que falham.
- [ ] **Passo 3:** implementar o domínio, os casos de uso, o repositório Prisma, a migration, as rotas, o middleware e a composição. O middleware espelha o `autenticar` atual (Bearer, verificação, sessão relida no banco a cada requisição, sem cache de perfil). `GET /api/portal/v1/sessao` devolve `{contaId, nomeConta, nivel}`, sem e-mail.
- [ ] **Passo 4:** rodar os testes da tarefa e o teste de arquitetura. PASSA.
- [ ] **Passo 5:** `revisor-seguranca` nos arquivos da tarefa. Commit `feat(acesso): contas de portal e autenticação do portal (plano 006, Tarefa A)`.

## Tarefa B — Módulo `parceiros`: política e leituras do portal (T3.2)

**Files:**
- Create: `apps/api/src/modules/parceiros/{dominio/politica.ts, casos-de-uso/portas.ts, casos-de-uso/consultas-portal.ts, adaptadores/leads-por-atendimento.ts, adaptadores/numeros-por-painel.ts, adaptadores/landings-por-catalogo.ts, entrada/rotas.ts, testes/*.ts, index.ts}`
- Modify: `apps/api/src/modules/atendimento/index.ts` e Create: `apps/api/src/modules/atendimento/casos-de-uso/leads-do-parceiro.ts` (leitura pública dos leads entregues de uma conta)
- Modify: `apps/api/src/modules/painel/{casos-de-uso/portas.ts, casos-de-uso/portal.ts (novo), adaptadores/leitor-painel-portal-prisma.ts (novo), index.ts}`; Create: migration `<data>_painel_portal/` com a visão `painel.landings_conta`
- Modify: `apps/api/.dependency-cruiser.cjs` (módulo `parceiros`), `apps/api/src/http/app.ts` (monta as rotas do `parceiros` sob `/api/portal/v1`)
- Modify: `packages/contracts/src/portal.ts` (respostas separadas por nível: `ResumoPortal`, `FunilPortal`, `LeadPortalItem`, `LeadPortalDetalhe`)
- Test: `apps/api/test/parceiros/politica.test.ts`, `apps/api/test/parceiros/rotas-portal.test.ts`, `apps/api/test/parceiros/isolamento.integracao.test.ts`, `apps/api/test/painel/portal.integracao.test.ts`

**Interfaces:**
- Consumes: `SessaoPortal` (Tarefa A, de `res.locals["sessaoPortal"]`).
- Produces:
  - `type AcaoPortal = "ver_numeros" | "ver_leads" | "mover_etapa" | "registrar_venda"`;
  - `PoliticaPortal.permitir(sessao, acao, alvo?: {contaId: Id}) -> Resultado<true>`: nível 1 só `ver_numeros`; nível 2 + `ver_leads`; nível 3 + `mover_etapa` e `registrar_venda`; alvo de outra conta → `NAO_ENCONTRADO`; ação acima do nível → `SEM_PERMISSAO`;
  - `PoliticaPortal.filtrar<C extends {contaId?: Id}>(sessao, consulta: C) -> C & {contaId: Id}`: sobrescreve qualquer `contaId` recebido pela da sessão;
  - `atendimento`: `LeadsDoParceiro.listarEntregues(contaId, {periodo, campanhaId?, nichoId?, limite, deslocamento}) -> Pagina<LeadEntregueLido>` e `LeadsDoParceiro.detalheEntregue(contaId, leadId) -> LeadEntregueLido | null`, com `LeadEntregueLido = {id, nome, telefone, email, respostas, etapaId, etapaNome, categoria, funilId, entregueEm, campanhaNome, nichoNome}` (sem `possivelMesmoContato`);
  - `painel`: `PainelDoPortal.resumo(contaId, {periodo, campanhaId?, nichoId?}) -> {funil: LinhaFunil[], landings: {id, nome, subdominio, acessos: null}[]}` (a Tarefa C acrescenta `vendas`);
  - rotas `GET /api/portal/v1/{resumo, funil, landings}` (todos os níveis), `GET /api/portal/v1/leads` e `/leads/:id` (níveis 2 e 3).

- [ ] **Passo 1: testes que falham** (Foco de revisão nº 1 e nº 3):
  - `parceiro_A_pedindo_lead_de_B_recebe_nao_encontrado`: sessão da conta A, `GET /leads/<id de lead entregue de B>` → 404 `NAO_ENCONTRADO`, com corpo igual (exceto `requestId`) ao de um uuid inexistente.
  - `parceiro_A_pedindo_metrica_de_B_recebe_nao_encontrado`: `GET /resumo?contaId=<B>`, `/funil?campanhaId=<campanha de B>` e `/funil?nichoId=<nicho de B>` → 404 `NAO_ENCONTRADO`; nunca números de B.
  - `nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta`: com leads de nome, telefone e e-mail conhecidos, percorrer todas as rotas `GET` do portal com sessão de nível 1; nenhum corpo contém esses textos; `/leads` e `/leads/:id` → 403 `SEM_PERMISSAO`.
  - `nivel2_nao_altera`: `permitir(nivel2, "mover_etapa" | "registrar_venda", {contaId: A})` → `SEM_PERMISSAO` (a Tarefa C repete pelo HTTP em `POST /leads/:id/etapa` e `/venda`: 403 e o lead não muda).
  - `nivel3_altera_so_lead_entregue_a_ele`: na política, `permitir(nivel3, "mover_etapa", {contaId: B})` → `NAO_ENCONTRADO`; para A → ok (a ação em si é testada na Tarefa C).
  - `rebaixar_nivel_corta_dados_na_hora`: sessão nível 2 lê `/leads`; o CEO troca para `1_AGREGADO`; a requisição seguinte → 403 e `/resumo` sem dado pessoal.
  - `numeros_contam_todos_lista_so_entregues` (D8): 5 leads da conta, 2 entregues → `/resumo` conta 5 entradas; `/leads` lista 2.
  - `portal_nao_revela_possivel_mesmo_contato`: lead entregue com `PossivelMesmoContato` → nenhum campo ou flag disso em `/leads/:id`.
  - `contaId_do_cliente_e_ignorado`: `filtrar` devolve a `contaId` da sessão mesmo com outra na consulta.
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/api test -- parceiros painel/portal` e conferir que falham.
- [ ] **Passo 3:** implementar a política (domínio puro), as consultas, os adaptadores e as visões. Os contratos de nível 1 são esquemas Zod **sem** campos pessoais (não é um filtro sobre o esquema completo). As rotas validam `periodo` e ids com Zod e gravam `rotaModelo` (o log nunca leva o caminho cru).
- [ ] **Passo 4:** rodar os testes da tarefa e o de arquitetura. PASSA.
- [ ] **Passo 5:** `revisor-seguranca`. Commit `feat(parceiros): política do portal e leituras por nível (plano 006, Tarefa B)`.

## Tarefa C — Entrega, etapa pelo parceiro e venda (T3.3)

**Files:**
- Modify: `packages/database/prisma/schema.prisma` (`atendimento.lead`: `entregueEm`, `entreguePorId`; `atendimento.movimento_lead`: `atorContaPortalId` opcional e `correcaoGestor` com motivo; schema novo `vendas`: `Venda`, enums `OrigemVenda`, `EstadoVenda`); Create: migrations `<data>_atendimento_entrega/` e `<data>_vendas/` (esta cria também a visão `painel.vendas_conta` sobre `vendas.venda`); Modify: `apps/api/src/modules/painel/{casos-de-uso/portal.ts, adaptadores/leitor-painel-portal-prisma.ts}` (`resumo` ganha `vendas: {quantidade, valorCentavos}`) e `apps/api/src/modules/parceiros/entrada/rotas.ts` (`GET /api/portal/v1/vendas`, todos os níveis, sem dado pessoal)
- Create: `apps/api/src/modules/atendimento/casos-de-uso/entrega.ts`, `apps/api/src/modules/atendimento/dominio/entrega.ts`; Modify: `apps/api/src/modules/atendimento/casos-de-uso/etapas.ts` (`moverPeloParceiro`, `corrigirPeloGestor`; bloqueio do atendente), `apps/api/src/modules/atendimento/dominio/{lead.ts, eventos.ts, auditoria.ts}`, `apps/api/src/modules/atendimento/entrada/rotas-trabalho.ts` (`POST /api/crm/v1/atendimento/leads/:id/entregar` e `/corrigir-etapa`), `apps/api/src/modules/atendimento/index.ts`
- Create: `apps/api/src/modules/vendas/{dominio/venda.ts, dominio/eventos.ts, casos-de-uso/portas.ts, casos-de-uso/registrar-venda.ts, adaptadores/repositorio-vendas-prisma.ts, testes/repositorio-vendas-memoria.ts, index.ts}`
- Create: `apps/api/src/modules/parceiros/casos-de-uso/acoes-portal.ts`; Modify: `apps/api/src/modules/parceiros/entrada/rotas.ts` (`POST /api/portal/v1/leads/:id/etapa` e `/venda`), `apps/api/.dependency-cruiser.cjs` (módulo `vendas`)
- Test: `apps/api/test/atendimento/entrega.test.ts`, `apps/api/test/atendimento/entrega.integracao.test.ts`, `apps/api/test/parceiros/acoes-portal.test.ts`, `apps/api/test/vendas/venda.test.ts`

**Interfaces:**
- Consumes: `Etapas.mover` e `aplicarMovimento` (T1.3/T1.6); `PoliticaPortal.permitir` (Tarefa B); `ContasDoCatalogo` do `atendimento` ampliado com `nivelPortal(contaId) -> NivelPortal | null`.
- Produces:
  - `Entrega.entregar(leadId, ator: AtorAtendimento, {acompanharEm: Date, requestId}) -> Resultado<{lead: Lead; tarefa: Tarefa}>`; conflitos `LEAD_JA_ENTREGUE`, `LEAD_ENCERRADO`, `JORNADA_SEM_ENTREGA`;
  - evento `LeadEntregue {leadId, contaId, entreguePorId}`;
  - `controleDaEtapa(lead, nivelAtual) -> "MOSAICO" | "PARCEIRO"` (domínio puro, D10);
  - `Etapas.moverPeloParceiro(leadId, etapaId, sessao: {contaId}, {motivoPerda?, valorCentavos?, requestId, tx?}) -> Resultado<LeadNaEtapa>`;
  - `Etapas.corrigirPeloGestor(leadId, etapaId, ator, {motivoCorrecao: string; proxima?; requestId}) -> Resultado<LeadNaEtapa>`;
  - `Portal.moverEtapa(sessao, leadId, etapaId, {motivoPerda?})` e `Portal.registrarVenda(sessao, leadId, {etapaGanhoId, valorCentavos})` em `parceiros/casos-de-uso/acoes-portal.ts`, que movem e registram a venda na mesma unidade de trabalho;
  - `vendas`: `RegistrarVenda.executar(tx, {origem, leadId, contaId, valorCentavos, registradaPor: {tipo: "CONTA_PORTAL" | "USUARIO"; id: Id}})` e `CancelarVendaDoLead.executar(tx, {leadId, motivo, atorId})`; evento `VendaRegistrada {vendaId, leadId, contaId, origem, valorCentavos}`.

- [ ] **Passo 1: testes que falham** (nomes do mestre primeiro):
  - `apos_entrega_atendente_nao_move_etapa_nivel3`: conta nível 3, lead entregue → `Etapas.mover` pelo atendente responsável = `SEM_PERMISSAO` motivo `LEAD_COM_PARCEIRO`.
  - `gestor_corrige_com_motivo_auditado`: `corrigirPeloGestor` sem motivo → `VALIDACAO` (`campo: "motivoCorrecao"`); com motivo → move, a auditoria tem `acao: "lead.etapa.corrigida_pelo_gestor"` com ids, e o motivo fica só no movimento (não no log nem no evento).
  - `tarefa_vira_acompanhamento`: depois de `entregar`, o lead tem exatamente uma tarefa `ABERTA`, do tipo `ACOMPANHAMENTO`, com o vencimento informado; a `PROXIMA_ACAO` anterior fica `CANCELADA`.
  - `venda_portal_exige_valor`: nível 3 movendo para etapa `GANHO` sem `valorCentavos`, com 0 ou negativo → `VALIDACAO` motivo `VENDA_EXIGE_VALOR`; nada muda.
  - `proposta_nao_conta_como_venda`: mover para uma etapa `EM_ANDAMENTO` (ex.: "Proposta") → nenhuma `Venda`; `GANHO` com valor → uma `Venda` origem `PORTAL` e um `VendaRegistrada` no outbox.
  - `nivel1e2_mosaico_continua_movendo`: lead entregue em conta de nível 1 e 2 → o atendente move normalmente; o portal → 403 `SEM_PERMISSAO`.
  - `parceiro_A_movendo_lead_de_B_recebe_nao_encontrado`: `POST /api/portal/v1/leads/<lead de B>/etapa` → 404.
  - `vendeu_duas_vezes_gera_uma_venda`: duas chamadas iguais concorrentes → uma `Venda`; a outra = `CONFLITO` `LEAD_JA_NA_ETAPA`.
  - `parceiro_nao_ve_lead_nao_entregue`: lead da conta, não entregue → 404 no detalhe e na ação.
  - `parceiro_nao_reabre_lead_encerrado`: lead `GANHO` ou `PERDIDO` → mover para `NOVO`/`EM_ANDAMENTO` pelo portal = `CONFLITO` `LEAD_ENCERRADO`.
  - `rebaixar_de_nivel3_devolve_controle_a_mosaico`: lead entregue com a conta no nível 3; o CEO muda para 2 → o atendente move; o portal → 403.
  - `correcao_que_tira_de_ganho_cancela_venda`: o gestor corrige um lead `GANHO` para `EM_ANDAMENTO` → a venda fica `CANCELADA`, com o mesmo motivo.
  - `entregar_so_comprador_parceiro_aberto`: lead `AFILIADO`/`EMPRESA` → `CONFLITO` `JORNADA_SEM_ENTREGA`; entregue de novo → `LEAD_JA_ENTREGUE`.
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/api test -- entrega acoes-portal vendas` e conferir que falham.
- [ ] **Passo 3:** implementar. A ordem de travas segue a do `Etapas.mover` (lead → etapa). O movimento pelo parceiro grava `atorContaPortalId` e entra na linha do tempo como "Parceiro". `podeMexerNoLead` passa a consultar `controleDaEtapa`.
- [ ] **Passo 4:** rodar os testes da tarefa, os do `atendimento` (sem regressão) e o de arquitetura. PASSA.
- [ ] **Passo 5:** `revisor-seguranca`. Commit `feat(atendimento,vendas,parceiros): entrega, etapa pelo parceiro e venda do portal (plano 006, Tarefa C)`.

## Tarefa D — Avisos ao parceiro: portal e e-mail (T3.5)

**Files:**
- Modify: `packages/database/prisma/schema.prisma` (schema `notificacoes`: `CanalAviso` ganha `PORTAL` e `EMAIL`; tabelas `AvisoPortal`, `ModeloMensagem`, `EnvioEmail`); Create: migration `<data>_notificacoes_portal_email/`
- Create: `apps/api/src/modules/notificacoes/dominio/{modelo-mensagem.ts, aviso-portal.ts, corte-por-nivel.ts}`, `apps/api/src/modules/notificacoes/casos-de-uso/avisos-ao-parceiro.ts`, `apps/api/src/modules/notificacoes/adaptadores/{email-falso.ts, email-resend.ts, repositorio-avisos-portal-prisma.ts, modelos-prisma.ts, destinatarios-por-acesso.ts}`, `apps/api/src/modules/notificacoes/testes/{email-espiao.ts, avisos-portal-memoria.ts}`
- Modify: `apps/api/src/modules/notificacoes/casos-de-uso/portas.ts`, `apps/api/src/modules/notificacoes/entrada/manipuladores.ts` (`LeadRecebido` de comprador e `LeadEntregue`), `apps/api/src/modules/notificacoes/index.ts`, `apps/api/src/http/config.ts` (variáveis de e-mail), `apps/api/src/worker.ts`, `apps/api/src/composicao.ts`
- Create: CLI `apps/api/src/cli/semear-modelos.ts` (versão 1 dos modelos com texto `[PENDENTE]`, rodada pelo `docker/dev/iniciar.sh` como os outros seeds)
- Modify: `apps/api/src/modules/parceiros/entrada/rotas.ts` (`GET /api/portal/v1/avisos`, `POST /api/portal/v1/avisos/:id/lido`)
- Test: `apps/api/test/notificacoes/avisos-parceiro.test.ts`, `apps/api/test/notificacoes/email-resend.test.ts`, `apps/api/test/notificacoes/avisos-parceiro.integracao.test.ts`

**Interfaces:**
- Consumes: `LeadRecebido` (`captacao`), `LeadEntregue` (Tarefa C); `ContasPortalAtivas.daConta(contaId) -> {contaPortalId, email, nivel} | null` (adaptador sobre o `acesso` e o `catalogo`).
- Produces:
  - `interface EnvioDeEmail { enviar(m: {para: string; assunto: string; texto: string; html: string; idempotencia: string}): Promise<void> }` (lança em falha);
  - `EmailResend(opcoes: {chave: string; remetente: string; fetch?: typeof fetch; timeoutMs?: number})`: `POST https://api.resend.com/emails` com `Idempotency-Key`; erro HTTP ou timeout lança, e a mensagem do erro nunca leva destinatário nem corpo;
  - `montarAvisoParceiro(modelo, nivel, dados: {leadId; campanhaNome?; nichoNome?; urlPortal}) -> {assunto, texto, html, link}`: no nível 1 ignora qualquer campo pessoal; o link é `<urlPortal>/` no nível 1 e `<urlPortal>/leads/<leadId>` nos níveis 2 e 3;
  - `AvisosAoParceiro.enviar(evento, canais: ("PORTAL" | "EMAIL")[])`: amplia o `Notificacoes.enviar` do mestre com os canais `PORTAL` e `EMAIL`.

- [ ] **Passo 1: testes que falham** (Foco de revisão nº 5):
  - `email_nivel1_sem_nome_telefone_email`: lead com nome "EXEMPLO FICTÍCIO Ana", telefone e e-mail conhecidos; conta nível 1; `LeadRecebido` e `LeadEntregue` → o e-mail capturado pelo espião não contém nenhum dos três nem as respostas, em assunto, texto e html.
  - `email_nivel2e3_com_link_para_portal_sem_dado_no_url`: níveis 2 e 3 → o link é exatamente `<CRM_PORTAL_URL_PUBLICA>/leads/<uuid>`, sem query string, e o corpo de "lead novo" também não traz dado pessoal (D8: o lead ainda não foi entregue).
  - `falha_de_email_reprocessada_pelo_outbox`: o espião lança na primeira chamada → o evento volta para nova tentativa; na segunda sai um e-mail só; `envio_email` fica `ENVIADO`; uma terceira entrega do mesmo evento não reenvia.
  - `aviso_portal_nivel1_sem_dado_pessoal`: o aviso no portal guarda só `tipo`, `leadId` (nunca exposto ao nível 1 na API) e datas; `GET /avisos` do nível 1 não devolve `leadId`.
  - `conta_bloqueada_ou_sem_portal_nao_recebe_aviso`: `BLOQUEADA`, `CONVIDADA` ou conta sem `ContaPortal` → nenhum aviso e nenhum e-mail.
  - `resend_recusa_modelo_nao_revisado`: `EmailResend` com modelo `revisadoPelaMarcaEm = null` → não chama o `fetch` e registra `MODELO_NAO_REVISADO` (só ids); o `EmailFalso` envia normalmente.
  - `resend_monta_requisicao_certa`: com `fetch` falso, confere URL, método, `Authorization: Bearer <chave>`, `Idempotency-Key` e corpo; resposta 500 lança; timeout lança.
  - `config_resend_sem_chave_recusa_subir`: `CRM_EMAIL_PROVEDOR=resend` sem `RESEND_API_KEY` ou sem `CRM_EMAIL_REMETENTE` → `carregarConfig` lança.
  - `log_de_falha_de_email_sem_destinatario`: o logger espião não contém o e-mail da conta nem o assunto.
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/api test -- avisos-parceiro email-resend` e conferir que falham.
- [ ] **Passo 3:** implementar. Os textos da versão 1 ficam `[PENDENTE]` com uma estrutura mínima (saudação, frase do evento e link). O `guardiao-da-marca` revisa a estrutura e as variáveis, não um texto final.
- [ ] **Passo 4:** rodar os testes da tarefa e os de `notificacoes` (sem regressão do canal `CRM`). PASSA.
- [ ] **Passo 5:** `revisor-seguranca` e `guardiao-da-marca`. Commit `feat(notificacoes): avisos ao parceiro no portal e por e-mail (plano 006, Tarefa D)`.

## Tarefa E — CRM: contas de portal e "Entregar ao parceiro"

**Files:**
- Modify: `apps/crm/src/paginas/configuracao/contas.tsx` (bloco "Portal" por conta de parceiro: estado, e-mail mascarado, Convidar, Bloquear, Liberar; só com `portal.gerenciar`); Create: `apps/crm/src/api/contas-portal.ts`
- Modify: `apps/crm/src/paginas/operacao/acoes-lead.tsx` e `ficha-lead.tsx` (ação "Entregar ao parceiro" com a data do acompanhamento; selo "Com o parceiro" quando o controle é do parceiro; "Corrigir etapa" com motivo para gestores; linha do tempo mostra "Parceiro")
- Modify: `apps/crm/src/erros/mensagens.ts` (motivos novos: `CONTA_SEM_NIVEL_PORTAL`, `CONTA_PORTAL_JA_EXISTE`, `LEAD_JA_ENTREGUE`, `LEAD_ENCERRADO`, `JORNADA_SEM_ENTREGA`, `LEAD_COM_PARCEIRO`, `VENDA_EXIGE_VALOR`)
- Test: `apps/crm/test/contas-portal.test.tsx`, `apps/crm/test/entregar-ao-parceiro.test.tsx`

**Interfaces:**
- Consumes: rotas CRM das Tarefas A e C.
- Produces: telas. Nenhuma interface nova para tarefas seguintes.

- [ ] **Passo 1: testes que falham:**
  - `bloco_portal_so_para_ceo_e_conta_parceiro`: o gestor de parceiro não vê os botões; a conta `INTERNA` não mostra o bloco; o parceiro sem nível mostra "Escolha o nível do portal antes de convidar".
  - `convidar_valida_email_e_mostra_mascarado`.
  - `bloquear_pede_confirmacao` (AlertDialog, como nas exclusões do plano 004).
  - `entregar_so_aparece_em_comprador_aberto_nao_entregue` e `entregar_exige_data_de_acompanhamento`.
  - `lead_com_parceiro_mostra_selo_e_esconde_mover_para_atendente`; para o gestor aparece "Corrigir etapa", com motivo obrigatório.
  - `todo_motivo_tem_mensagem` (o teste que já existe continua verde com os motivos novos).
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/crm test -- contas-portal entregar-ao-parceiro` e conferir que falham.
- [ ] **Passo 3:** implementar com os componentes do `packages/ui` (skill `shadcn`).
- [ ] **Passo 4:** testes PASSAM; `web-design-guidelines` nos arquivos alterados.
- [ ] **Passo 5:** `guardiao-da-marca`. Commit `feat(crm): contas de portal e entrega ao parceiro (plano 006, Tarefa E)`.

## Tarefa F — App `apps/portal`: casca, login e Docker (T3.4, parte 1)

**Files:**
- Create: `apps/portal/{package.json, index.html, vite.config.ts, tsconfig.json, vitest.config.ts, eslint.config.js}`, `apps/portal/src/{main.tsx, ambiente.ts, estilos.css, fontes.css, app/provedor-clerk.tsx, app/rotas.tsx, app/casca.tsx, api/cliente.ts, api/sessao.ts, erros/mensagens.ts, paginas/entrar.tsx, paginas/sem-acesso.tsx}`, `apps/portal/public/brand/` (cópia sem alteração de `../marca/logotipos/mosaico-logo.svg` e `mosaico-icon.svg`), `apps/portal/src/fontes/` (cópia de `WorkSans-VariableFont_wght.ttf` e da `OFL.txt`)
- Modify: `compose.yaml` (serviço `portal`, `127.0.0.1:5281`, mesmos volumes nomeados no padrão do `crm`), `docker/dev/iniciar.sh` (caso `portal`), `package.json` da raiz (`check:bundle` também no `apps/portal/dist`: sem Geist, sem Phosphor; com Work Sans), `apps/api/.dependency-cruiser.cjs` ou regra equivalente na raiz (`apps/portal` não importa `apps/crm`), `docs/11-ambiente-e-deploy.md` (porta, serviço, variáveis)
- Test: `apps/portal/test/{casca.test.tsx, sessao.test.tsx, mensagens.test.ts}`

**Interfaces:**
- Consumes: `GET /api/portal/v1/sessao` (Tarefa A); contratos de `packages/contracts/src/portal.ts`.
- Produces: `usarSessaoPortal() -> {contaId, nomeConta, nivel}` (TanStack Query); `ClientePortal` (Axios com `Authorization: Bearer` do `getToken()` do Clerk, `requestId` exibido nos erros); a casca com o menu por nível (`Início`, `Funil`, `Vendas`, `Landings`, `Avisos`; `Leads` só nos níveis 2 e 3).

- [ ] **Passo 1: testes que falham:**
  - `build_recusa_sem_chave_do_portal`: sem `VITE_PORTAL_CLERK_PUBLISHABLE_KEY` ou `VITE_PORTAL_API_URL`, `ambiente.ts` lança (o mesmo padrão do CRM).
  - `menu_nivel1_sem_leads` e `menu_nivel3_com_leads`.
  - `sem_conta_de_portal_mostra_sem_acesso`: a API responde 403 → tela "Sem acesso" com o texto `[PENDENTE: contato da Mosaico]`, sem botão de cadastro.
  - `token_so_em_memoria`: nenhum `localStorage`/`sessionStorage` recebe o token.
  - `todo_motivo_tem_mensagem` (portal).
- [ ] **Passo 2:** rodar `pnpm --filter @mosaico-crm/portal test` e conferir que falha.
- [ ] **Passo 3:** implementar. `@font-face` da Work Sans com `font-display: swap` e fallback `Arial, sans-serif`; cabeçalho grafite ou laranja `#F25017` com o logo branco oficial; `<meta name="robots" content="noindex">`; CSP no `index.html` como no CRM. Tela de login do Clerk em pt-BR, sem telemetria e sem link de cadastro.
- [ ] **Passo 4:** testes PASSAM; `pnpm dev:up` sobe o serviço `portal` saudável (`docker compose ps`); `pnpm verificar` verde.
- [ ] **Passo 5:** `revisor-seguranca` (CSP, token, CORS) e `guardiao-da-marca` (logo, cor, fonte). Commit `feat(portal): app do portal com login e casca (plano 006, Tarefa F)`.

## Tarefa G — Telas do portal (T3.4, parte 2)

**Files:**
- Create: `apps/portal/src/paginas/{inicio.tsx, funil.tsx, leads.tsx, lead.tsx, vendas.tsx, landings.tsx, avisos.tsx}`, `apps/portal/src/api/{resumo.ts, leads.ts, avisos.ts}`, `apps/portal/src/componentes/{filtro-periodo.tsx, acoes-lead.tsx}`
- Test: `apps/portal/test/{inicio.test.tsx, leads.test.tsx, lead.test.tsx, avisos.test.tsx, landings.test.tsx}`

**Interfaces:**
- Consumes: rotas das Tarefas B, C e D; `usarSessaoPortal` (Tarefa F).
- Produces: telas.

- [ ] **Passo 1: testes que falham:**
  - `inicio_mostra_numeros_do_periodo_sem_selo_ativo_passivo`.
  - `leads_lista_so_entregues_com_filtros_na_url_sem_dado_pessoal` (período, campanha, nicho na query; nada de nome ou telefone na URL).
  - `lead_nivel2_sem_acoes` e `lead_nivel3_move_etapa_e_vendeu_pede_valor` (campo de valor em BRL, convertido para centavos; motivo ao escolher Perdido).
  - `landings_vazia_explica_fase_5`: sem landings → estado vazio "As landings aparecem aqui quando forem publicadas."; com landings → acessos `[PENDENTE]`.
  - `avisos_consulta_a_cada_60s_e_marca_lido`.
  - `erro_mostra_requestId_sem_detalhe_tecnico`.
- [ ] **Passo 2:** rodar os testes e conferir que falham.
- [ ] **Passo 3:** implementar. O gráfico do funil reaproveita o padrão do painel do CRM, com carga sob demanda; se o `recharts` entrar no portal, fica no pedaço da rota `/funil`. Toda copy nova passa pelo `guardiao-da-marca`; sem aprovação, fica `[PENDENTE]`.
- [ ] **Passo 4:** testes PASSAM; `web-design-guidelines` nos arquivos; `pnpm verificar` verde.
- [ ] **Passo 5:** `guardiao-da-marca`. Commit `feat(portal): telas de números, leads, vendas, landings e avisos (plano 006, Tarefa G)`.

## Tarefa H — Contas de teste, validação no BrowserOS neo e fechamento

**Files:**
- Create: `apps/api/src/cli/semear-demo-portal.ts` (recusa `NODE_ENV=production`; por conta Canella & Santos, AVENOS e Free Automóveis: oferta, campanha, nicho e chave **EXEMPLO FICTÍCIO** se faltarem; 6 leads `COMPRADOR_PARCEIRO` pela porta de entrada `ReceberLead`, com nomes "EXEMPLO FICTÍCIO Lead N", telefones `+55 11 90000-00NN` e e-mails `lead-N@example.com`; entrega 3 de cada conta); Test: `apps/api/test/cli/semear-demo-portal.test.ts` (`demo_recusa_producao`, `demo_idempotente`)
- Create: `docs/relatorios/fase-3.md`; Modify: `progress.md`, `AGENTS.md` (estado e estrutura: `apps/portal`, módulos `parceiros` e `vendas`), `docs/pendencias.md`, `docs/03-arquitetura.md`, `docs/09-contratos-api-e-seguranca.md` (rotas do portal, capacidade `portal.gerenciar`, motivos), `docs/13-painel-e-kpis.md` (painel do portal), `docs/adr-001-stack.md` §4 (Clerk do portal resolvido)

- [ ] **Passo 1:** com autorização (X1 e X2 já feitos), o CEO de desenvolvimento define os níveis (Canella `1_AGREGADO`, AVENOS `2_LISTA`, Free `3_STATUS`) e convida as três contas pelo CRM com e-mails `<nome>+clerk_test@example.com` (X3). Rodar `semear-demo-portal`.
- [ ] **Passo 2: validação no BrowserOS neo** (três contas de teste, 1280, 1440 e 390 px), a do mestre T3.4: cada conta vê **exatamente o seu nível e nada de outra conta**:
  - Canella (nível 1): Início, Funil, Vendas, Landings, Avisos; sem menu Leads; `/leads` digitado → "Sem permissão"; nenhum nome, telefone ou e-mail em nenhuma tela; aviso de lead novo sem dado.
  - AVENOS (nível 2): lista só com os 3 entregues; detalhe sem ações; os números contam os 6.
  - Free (nível 3): move a etapa; "Vendeu" sem valor bloqueia; com valor, a venda aparece em Vendas e no CRM (linha do tempo "Parceiro"); no CRM, o atendente não move esse lead e o gestor corrige com motivo.
  - Isolamento: com a sessão da Free, abrir `/leads/<id de lead da AVENOS>` → "Não encontrado".
  - CRM: CEO bloqueia a AVENOS → a sessão aberta da AVENOS cai em "Sem acesso" na próxima ação; liberar devolve o acesso.
  - Token cruzado: a sessão do portal não abre o CRM em `127.0.0.1:5280` (login do CRM pedido de novo).
  - Registrar também o que não foi validado (ex.: e-mail real, que fica no adaptador falso; celular real).
- [ ] **Passo 3:** `guardiao-da-marca` em todas as telas do portal e nos modelos; `revisor-seguranca` no branch; `pnpm verificar` e `pnpm audit --audit-level high` verdes.
- [ ] **Passo 4:** revisão final do branch (Opus) e uma rodada de correções; relatório `docs/relatorios/fase-3.md` com o contrato de entrega do `../../docs/GOVERNANCA.md`.
- [ ] **Passo 5:** atualizar `progress.md` (o que foi validado e o que não foi), `AGENTS.md` e as pendências. Commit `docs: fechamento da Fase 3 (plano 006, Tarefa H)`. Push e PR só com autorização.

## Validação (resumo)

| O quê | Onde |
| --- | --- |
| Testes obrigatórios do mestre (T3.1 a T3.5, mesmos nomes) | Tarefas A, B, C e D |
| Foco nº 1 (A pede de B) e nº 5 (aviso nível 1) | Tarefas B, C e D |
| Três contas de teste no BrowserOS neo | Tarefa H |
| `guardiao-da-marca` | D, E, F, G e H |
| `revisor-seguranca` | A, B, C, D, F e H |

## Riscos e reversão

| Risco | Mitigação |
| --- | --- |
| Login compartilhado não identifica a pessoa (spec §9 item 5) | Auditoria pela conta; usuários individuais ficam como evolução. Registrado |
| Portal sem 2FA | Só convite, senha forte e bloqueio imediato pelo CEO. 2FA PENDENTE antes da produção |
| Dado pessoal ao parceiro sem base legal aprovada | Fase pronta = local com dados EXEMPLO FICTÍCIO. Produção exige o aceite LGPD (`docs/pendencias.md`) |
| E-mail real sair por engano | Provedor padrão `falso`; Resend exige configuração explícita e recusa modelo não revisado |
| Nomes reais dos parceiros ao lado de dados fictícios no dev (D19) | Só no banco local; leads com o prefixo EXEMPLO FICTÍCIO; nada publicado |
| Reversão | Migrations aditivas; desligar o serviço `portal` e o prefixo `/api/portal/v1` não afeta o CRM |

## Pendências que este plano deixa abertas

- Textos dos e-mails e das telas do portal (`[PENDENTE]` até a copy aprovada pela marca).
- Conta Resend, domínio verificado e remetente.
- Instância de produção do Clerk do portal e o 2FA do portal.
- DNS e deploy de `portal.mosaicovende.com.br`.
- Acessos das landings (Fase 5); gasto, custo por lead/venda e orgânico (Fase 6); comissões e venda unificada (Fase 7); aviso por WhatsApp (T4.6).
- Contato da Mosaico na tela "Sem acesso" do portal.
- Aceite LGPD para mostrar dado pessoal ao parceiro em produção.

## Pedido original

"Tarefa: escrever o plano da Fase 3 — Portal do parceiro do CRM Operação Mosaico. Só planejar: não implementar, não criar contas externas (Clerk, Resend) nem publicar nada." (sessão de 07/12/2026, a partir da sessão principal do usuário)
