# Plano 003 — Fase 1: Captura + fila

> **Nota (06/12/2026):** no CRM, Work Sans e Phosphor foram substituídos por Geist e Lucide (DEFINIDO pelo usuário; ver `docs/adr-001-stack.md`). O texto abaixo é o original.

Criado em 2026-12-03. Status: **aprovado pelo usuário em 03/12/2026, aguardando execução (Sonnet alto).**

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development. Um subagente implementa cada tarefa, outro revisa antes da próxima, e no fim há uma revisão do branch inteiro (Opus). Os passos usam caixas `- [ ]`. Modelo de execução: **Sonnet, esforço alto** (orquestração do usuário).
>
> Antes de escrever código de API ou React, carregue a skill `security-best-practices`. Antes de usar uma API de biblioteca nova (pg-boss, ws, React Router, TanStack Table, Recharts, date-fns), consulte a documentação pelo Context7.

- **Agente responsável:** `arquiteto` coordena. Implementam:
  - `backend-dados`: Tarefas A a H;
  - `frontend-crm`: Tarefas I, J e K (a parte de tela);
  - `arquiteto`: Tarefa L (fechamento).
- **Apoio:**
  - `qa`: BrowserOS neo nas Tarefas I, J e K;
  - `revisor-seguranca`: revisão das Tarefas A, F, H e K;
  - `guardiao-da-marca`: revisão das Tarefas I, J e K.
- **Base:**
  - `plans/plan-001-plano-mestre.md`, Fase 1 (T1.1 a T1.9). Os nomes, as regras e os **nomes de teste** de lá são o contrato deste plano;
  - `docs/spec.md` §5.2, §6.2, §6.3, §6.10 e §6.11;
  - `docs/adr-001-stack.md`, `docs/03-arquitetura.md`, `docs/09-contratos-api-e-seguranca.md`, `docs/10-testes-e-qualidade.md`, `docs/11-ambiente-e-deploy.md`;
  - `docs/pendencias.md` §3 (horários e prazos) e §9 (dívida da Fase 0 marcada "Fase 1").
- **T1.10 (Site Mosaico enviando ao CRM):** fora deste plano. Tem plano próprio em `../../Site-Mosaico/plans/plan-007-…`, que só executa depois das Tarefas B e F daqui (DEFINIDO pelo usuário em 03/12/2026).

**Objetivo:** um envio de teste pela porta pública cai na fila certa, com dono, prazo, origem e próxima ação. O atendente trabalha o lead no CRM, o CEO configura catálogo, filas e funis, e os avisos chegam em tempo real. O painel inicial mostra funil e equipe. Tudo rodando **no Docker local**.

## Objetivo (critérios de pronto)

1. `docker compose up` sobe `db`, `api`, `worker` e `crm` no projeto `crm-operacao-mosaico`, todos em `127.0.0.1`, com recarga automática ao editar o código.
2. `pnpm turbo run lint typecheck test build` verde, com o teste de arquitetura cobrindo os módulos novos.
3. Os testes de aceitação do plano mestre (T1.1 a T1.9) passam com os **mesmos nomes**.
4. O roteiro da T1.7 passa no BrowserOS neo (1280 e 1440), contra os containers:
   1. criar a chave;
   2. tentar ativar sem responsável (bloqueado);
   3. ativar;
   4. enviar um lead de teste pela porta pública;
   5. o lead aparece na fila certa, com dono e prazo, e o aviso chega sem recarregar a página;
   6. mover etapa;
   7. concluir a tarefa criando a próxima.
5. O painel mostra funil e equipe com definição e fonte em cada KPI.

## Fora do escopo

- **T1.10** (plano próprio no Site-Mosaico, ver acima).
- **Homologação, VPS, Neon, Cloudflare, Turnstile real, Sentry, Resend:** plano de infraestrutura separado, com autorização para cada recurso (DEFINIDO: desenvolvimento 100% local em Docker até tudo estar validado).
- **Imagem de produção** dos containers (Dockerfile multi-stage, build sem tsx): entra no plano da VPS. Aqui só o modo de desenvolvimento.
- **Entrega ao parceiro, portal e níveis** (Fase 3), **WhatsApp e inbox** (Fase 4), **landings publicadas** (Fase 5). A entidade `Landing` existe no catálogo, mas não é publicada.
- **Feriados** no cálculo de horário útil: não há calendário de feriados aprovado. Registrar como pendência; o cálculo considera só os dias e horários configurados.
- **OpenAPI gerado a partir do Zod:** continua não decidido; os contratos ficam em `packages/contracts`.

## Estado atual (diagnóstico, 03/12/2026)

- **Fase 0 na `main`** (`23816a4`, PR #1 em `mosaicolabs/CRM-EcossistemaMosaico`). 184 testes, 20 tarefas do turbo verdes.
- **Existe:** kernel (Id, Relógio, Resultado, eventos, unidade de trabalho, `Outbox`, porta `FilaDeTarefas` sem adaptador), `packages/database` (Prisma 7, schemas `acesso`, `auditoria`, `infra`), módulo `acesso` (perfis, convite, desativação, auditoria; o usuário já tem `contasNaCarteira: Id[]`, só usada pelo `GESTOR_PARCEIRO`), API Express em `/api/crm/v1` com Clerk, worker do outbox, `packages/ui`, casca do `apps/crm` sem roteador (só `/eu`).
- **Docker hoje:** `compose.yaml` só com o serviço `db` (`127.0.0.1:55432`). API, worker e web rodam fora do Docker com `pnpm`. Isso muda na Tarefa A.
- **Clerk dev:** cadastro só por convite, MFA obrigatório, Google desligado.
- **Dívida da Fase 0 que esta fase resolve:** M5 (primeiro login sem convite toma a trava a cada requisição) e a consulta dos eventos do outbox em `FALHOU` (M8, resto). As demais seguem em `docs/pendencias.md` §9.

### Versões novas (registro npm em 03/12/2026; todas publicadas até 19/11/2026, ≥ 14 dias)

| Pacote | Versão | Uso |
| --- | --- | --- |
| pg-boss | 12.38.2 | Adaptador da porta `FilaDeTarefas` (verificador de prazos periódico). ADR §1 |
| ws | 8.23.0 | WebSocket dos avisos na API (D5) |
| @types/ws | 8.18.2 | Tipos do `ws` |
| date-fns / @date-fns/tz | 4.4.0 / 1.5.0 | Horário útil no fuso `America/Sao_Paulo` |
| react-router | 8.5.2 | Rotas do `apps/crm` (a casca da Fase 0 não tem roteador) |
| @tanstack/react-table | 9.3.1 | Tabela da fila de leads |
| recharts | 3.11.0 | Gráficos do painel |

**Regras de instalação:** as da Fase 0 (versão exata, lockfile congelado, justificativa no `progress.md`, descer de versão só respeitando as 2 semanas, nunca `--force`). Se a API de alguma versão divergir do que este plano supõe, o implementador consulta o Context7 e registra a diferença no relatório.

## Decisões

| # | Pergunta | Decisão |
| --- | --- | --- |
| D1 | Escopo do plano | **DEFINIDO (usuário):** T1.1 a T1.9 aqui; T1.10 num plano do Site-Mosaico escrito por um subagente Opus |
| D2 | Onde a fase fica pronta | **DEFINIDO (usuário):** local, em Docker. `api`, `worker` e `crm` entram no Compose `crm-operacao-mosaico` junto do banco. Nada de servidores soltos do agente. VPS e homologação depois de tudo validado |
| D3 | Modo do Docker | **DEFINIDO (usuário):** desenvolvimento com o código montado do disco e recarga automática (tsx watch na API e no worker, Vite no web). Imagem de produção fica para o plano da VPS |
| D4 | Horários e prazo de primeiro contato | **DEFINIDO (usuário):** configuráveis na tela, **sem valor de fábrica**. A fila não ativa sem horário e prazo. Testes e o seed de desenvolvimento usam valores marcados `EXEMPLO FICTÍCIO` (8h–18h seg–sex, 30 min), só no `crm_dev` e no `crm_teste` |
| D5 | Avisos internos | **DEFINIDO (usuário):** WebSocket já na Fase 1. Recomendação de forma: servidor `ws` acoplado ao mesmo servidor HTTP da API, em `/api/crm/v1/tempo-real`. O token do Clerk vai na **primeira mensagem**, nunca na URL. O canal só avisa "há novidade" (tipo e id opaco); os dados vêm pela API REST, com as checagens de permissão de sempre. Ao desativar o usuário, o servidor fecha as conexões dele |
| D6 | Mesmo contato na mesma jornada e conta | **DEFINIDO (usuário):** telefone **ou** e-mail. Telefone normalizado (só dígitos; com 10 ou 11 dígitos recebe o prefixo `55`); e-mail em minúsculas e sem espaços. Qualquer um que bata vira histórico do lead existente |
| D7 | Gestor de parceiro | **DEFINIDO (usuário):** o CEO vincula as contas ao gestor no cadastro (o campo `contasNaCarteira` já existe). O servidor filtra filas, leads e painel por essas contas. Com mais de uma conta, a tela mostra um seletor limitado às dele; o servidor recusa conta fora da carteira com `NAO_ENCONTRADO` |
| D8 | Anti-robô | **DEFINIDO (usuário):** porta `VerificadorAntiRobo` e adaptador de teste identificado, que só sobe com `NODE_ENV` `development` ou `test` (em `production` a API não inicia com ele). Turnstile antes de qualquer captação real |
| D9 | Módulos novos | **Recomendado:** `catalogo` (schema `catalogo`), `atendimento` (schema `atendimento`: filas, carteiras, horários, funis, leads, tarefas, linha do tempo), `captacao` (schema `captacao`: recibos, idempotência, atribuição), `notificacoes` (schema `notificacoes`) e `painel` (só visões de leitura, schema `painel`). A captação chama o atendimento pela interface pública, **na mesma unidade de trabalho** (spec §6.2: tudo numa transação) |
| D10 | Endereço da porta pública | **Recomendado:** `POST /api/publico/v1/leads`, separado de `/api/crm`. A chave do formulário e a idempotência vão **no corpo** (`chaveFormulario`, `idempotencia`), alinhado ao plan-007 do site, que chama pela mesma origem via proxy. CORS próprio (`CRM_ORIGENS_PUBLICAS`, lista explícita, sem credenciais) para landings que chamarem direto. Limite por IP e por chave; o IP vem do `X-Forwarded-For` **só** quando a requisição chega de um proxy confiável (`CRM_TRUST_PROXY`). Resposta `201 {protocolo}` igual para contato novo ou existente |
| D12 | Chave de formulário do `/para-empresas` (5 serviços num formulário só) | **DEFINIDO (usuário, 03/12/2026): uma chave por serviço** (5 + uma para "Ainda não sei", que cai numa oferta genérica `EMPRESA`), escolhida pelo site conforme o serviço marcado. Mantém a regra do mestre "uma chave → uma oferta" sem mudar a T1.4. O seed cria a oferta genérica e as 6 chaves (inativas até ter fila com responsável) |
| D13 | Aceite LGPD | **DEFINIDO (usuário, 03/12/2026):** o comando de captação exige `aceite{versao}`. Até o texto jurídico ser aprovado, os formulários enviam a versão `PENDENTE`; o CRM grava e aceita só em `development`/`test` e recusa `PENDENTE` em `production` |
| D11 | Git e GitHub | **Recomendado:** branch `fase-1-captura-fila`, um commit por tarefa, push do branch ao fim de cada tarefa revisada (o remoto já existe e é privado). O PR para a `main` abre no fim, com sua autorização. O CI segue só manual |

## Restrições globais (valem para todas as tarefas)

- Tudo da Fase 0 continua valendo (`plan-002`, seção de mesmo nome): pacotes `@mosaico-crm/*`, envelope de erro, logs sem dados pessoais, Phosphor duotone, sem segredo em `VITE_*`.
- **Docker:** todas as portas publicadas só em `127.0.0.1`. API `3333`, web `5280`, banco `55432`. Os containers leem o `.env` da raiz pelo `env_file`; nenhum valor de segredo no `compose.yaml`.
- **Arquitetura:** um módulo só fala com outro pela `index.ts` dele ou por evento do outbox. O `painel` lê visões (views SQL ou tabelas de projeção), nunca tabelas dos outros módulos diretamente no código de domínio. O teste de arquitetura ganha a regra de que `modules/painel` não importa casos de uso de outros módulos.
- **Jornadas:** `LeadAfiliado`, `LeadEmpresa` e `LeadComprador` em tabelas próprias, com a base comum de atendimento. Nenhuma métrica soma jornadas sem rótulo.
- **Dados pessoais:** nenhum endpoint público lista leads nem revela se um contato existe. Telefone e e-mail nunca em log, URL, evento de outbox (só ids) nem mensagem do WebSocket.
- **Não inventar:** seeds com `[PENDENTE]` em tudo que não for nome conhecido. Valores de teste marcados `EXEMPLO FICTÍCIO`.
- **Fuso:** `America/Sao_Paulo` para todo cálculo de horário útil; instantes gravados em UTC.
- **Validação no navegador:** BrowserOS neo contra os containers, nunca Playwright. Capturas de tela não entram no git (pasta `evidence/` ignorada) e são apagadas ao fechar a tarefa; o resultado fica em texto no `progress.md`.

## Foco de revisão (Fase 1)

1. **Clique duplo, reenvio, mesmo telefone em duas jornadas** (Foco nº 2 do plano mestre). → Tarefa F, testes do mestre T1.4.
2. **Lead às 22h de sábado ou ninguém disponível** (Foco nº 3). → Tarefa E, testes do mestre T1.5.
3. **Atendente pega lead alheio trocando o id** na URL ou na requisição (fila de outra carteira, ou conta fora da carteira do gestor). Esperado: `NAO_ENCONTRADO`, sem revelar que existe. → Tarefa G, `atendente_nao_ve_lead_de_fila_alheia` e `gestor_parceiro_nao_ve_conta_fora_da_carteira`.
4. **WebSocket com token na URL, token vencido ou usuário desativado com a conexão aberta.** Esperado: token só na primeira mensagem; vencido fecha a conexão; desativar fecha as conexões abertas dele; nada de dado pessoal no canal. → Tarefa H.
5. **Porta pública como oráculo:** sondar se um telefone já existe pela resposta, pelo tempo ou pelo código. Esperado: mesma resposta e mesmo código para novo e existente; nenhum dado pessoal no log. → Tarefa F, `resposta_igual_para_contato_novo_ou_existente`.

---

## Tarefa A — Docker de desenvolvimento e adaptador de fila

**Entrega:**
- serviços `api`, `worker` e `crm` no `compose.yaml` (imagem `node:24-alpine` com o pnpm 10.33.2 via corepack), código montado, `node_modules` em volume nomeado por serviço, recarga automática;
- `api` depende do `db` saudável; aplica as migrations no início (`migrate deploy`) antes de subir; `healthcheck` em `GET /api/crm/v1/saude` (rota nova, pública, sem dados);
- `crm` (Vite) escuta `0.0.0.0` **dentro** do container e publica `127.0.0.1:5280`; a API publica `127.0.0.1:3333`;
- rede Docker externa `mosaico-local`, criada pelo Compose do CRM, com a API no apelido `crm-api` (o site entra nela pelo override `compose.crm.yaml` do plan-007; sem o override, cada projeto sobe sozinho);
- adaptador `pg-boss` da porta `FilaDeTarefas`, no schema `infra_fila` (não mistura com as tabelas do Prisma); o worker inicia o pg-boss;
- scripts na raiz: `pnpm dev:up`, `pnpm dev:down`, `pnpm dev:logs`;
- `docs/11-ambiente-e-deploy.md` e `AGENTS.md` com o fluxo novo.

**Interfaces, produz:** `FilaDeTarefasPgBoss implements FilaDeTarefas` (agendar tarefa periódica e tarefa única); `GET /api/crm/v1/saude -> {status:"ok"}`.

- [ ] Testes:
  - `saude_responde_sem_autenticacao_e_sem_dados`;
  - `fila_pgboss_agenda_e_executa_tarefa_periodica` (integração com o PostgreSQL de teste);
  - `fila_pgboss_nao_executa_duas_vezes_com_dois_workers`.
- [ ] Verificação manual: `pnpm dev:up` → os quatro serviços saudáveis em `docker compose ps`; editar um arquivo da API recarrega sem reiniciar o container.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa B — Catálogo mínimo e chaves de formulário (T1.1)

**Entrega:** módulo `catalogo`. CRUD de `Conta`, `Oferta`, `Campanha`, `Nicho`, `Landing` e `ChaveFormulario` (API REST em `/api/crm/v1/catalogo/*`, só CEO escreve). Seed idempotente:
- conta `INTERNA` "Mosaico": oferta "Renda Mosaico" (`AFILIADO`) e os cinco serviços (`EMPRESA`): Diagnóstico de vendas, Geração de leads, Consultoria comercial, Operação de vendas, Palestras comerciais;
- contas `PARCEIRO`: Canella & Santos, AVENOS, Free Automóveis, Rádio 88 FM, Bravite Tech. Todos os outros campos `[PENDENTE]`.

A chave de formulário é um valor aleatório opaco (não sequencial), gerado pelo servidor.

**Interfaces, produz:**
- `Catalogo.resolverChave(chave) -> Resultado<{jornada, contaId, ofertaId, campanhaId?, nichoId?, filaId}, ChaveInvalida | ChaveInativa>`;
- `Catalogo.ativarChave(ator, chaveId)`; consome `Filas.temResponsavelAtivo(filaId)` (Tarefa C) pela interface pública do `atendimento`.

**Ordem:** B e C se cruzam (ativar a chave exige fila com responsável). B entrega o catálogo com uma porta `VerificadorDeFila`; a Tarefa C liga o adaptador real.

- [ ] Testes (nomes do mestre): `ativar_chave_sem_responsavel_ativo_falha` (erro `FILA_SEM_RESPONSAVEL`), `ativar_chave_com_fila_ok`, `chave_inativa_nao_resolve`, `conta_interna_nao_tem_portal`, `jornada_da_oferta_define_jornada_da_chave`.
- [ ] Também: `seed_e_idempotente`, `so_ceo_altera_catalogo`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa C — Filas, carteiras, disponibilidade e horários (T1.2)

**Entrega:** no módulo `atendimento`: `Fila` (jornada + contas), `Carteira` (atendentes da fila), interruptor de disponibilidade do atendente, horário de trabalho por atendente, horário de atendimento por fila, `FilaReserva` única (do CEO, criada pelo seed), prazo de primeiro contato por fila **sem padrão** (D4). Liga o adaptador real de `VerificadorDeFila` da Tarefa B.

**Interfaces, produz:** `Filas.atendentesDisponiveis(filaId, instante) -> Usuario[]`; `Horario.proximoInstanteUtil(filaId, instante)`; `Horario.somarPrazoUtil(filaId, inicio, duracao) -> vencimento`; `Filas.temResponsavelAtivo(filaId)`. Consome `acesso` pela interface pública (usuário ativo e perfil).

- [ ] Testes (nomes do mestre): `indisponivel_por_interruptor`, `indisponivel_fora_do_horario_dele`, `prazo_util_atravessa_fim_de_semana` (sex 17h50 + 30 min úteis, expediente 8h–18h seg–sex → seg 8h20), `fila_sem_prazo_nao_ativa`.
- [ ] Também: `fila_sem_horario_nao_ativa`, `usuario_desativado_sai_do_rodizio`, `horario_usa_fuso_sao_paulo`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa D — Funis e etapas (T1.3)

**Entrega:** funil padrão editável (seed com etapas marcadas `EXEMPLO FICTÍCIO` até a gestão aprovar), funil próprio por conta ou campanha copiado do padrão, `categoriaBase` obrigatória, perder exige motivo. Precedência: campanha > conta > padrão.

**Interfaces, produz:** `Funis.funilDe(lead) -> Funil`; `Etapas.mover(lead, etapaId, ator, motivo?)`, que emite `EtapaAlterada`.

- [ ] Testes (nomes do mestre): `etapa_sem_categoria_invalida`, `perder_sem_motivo_falha`, `funil_proprio_tem_precedencia_sobre_padrao`, `excluir_etapa_com_leads_exige_destino`, `metricas_agrupam_por_categoria_base`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa E — Distribuição, prazos e alertas (T1.5)

Vem antes da porta pública porque `ReceberLead` consome `Distribuicao.atribuir`.

**Entrega:** rodízio dentro da carteira (ponteiro por fila, gravado e travado na mesma transação), fallback para a `FilaReserva`, tarefa `PROXIMA_ACAO` inicial com vencimento útil, verificador periódico de prazo pelo pg-boss (Tarefa A) que emite `PrazoEstourado` uma vez por tarefa, redistribuição manual pelo gestor, opção por fila de redistribuição automática **desligada por padrão**.

**Interfaces, produz:** `Distribuicao.atribuir(tx, lead, instante) -> {responsavelId, filaUsada}`; `Distribuicao.redistribuir(leadId, novoResponsavelId, gestor)`; `Prazos.verificar(instante)`.

- [ ] Testes (nomes do mestre, Foco nº 2 desta fase): `rodizio_alterna_entre_disponiveis_da_carteira` (A, B, A, B), `atendente_fora_da_carteira_nunca_recebe`, `ninguem_disponivel_vai_para_reserva_e_alerta_gestor`, `lead_as_22h_de_sabado_prazo_comeca_segunda_8h`, `prazo_estourado_alerta_atendente_e_gestor`, `auto_redistribuicao_desligada_nao_move`, `auto_redistribuicao_ligada_move_para_proximo`, `redistribuir_preserva_historico`.
- [ ] Também (integração): `rodizio_concorrente_nao_repete_atendente` (dois leads simultâneos na mesma fila → atendentes diferentes), `prazo_estourado_emitido_uma_vez`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa F — Receber lead: porta pública (T1.4)

**Entrega:** módulo `captacao` e o endpoint `POST /api/publico/v1/leads` (D10). Validação por jornada:
- `AFILIADO`: o contrato de `../../Site-Mosaico/apps/web/src/features/intake/schema.ts`, convertido para Zod 4 em `packages/contracts`, incluindo `interesse{produto, origem:"seu-produto", em}` e `frente`, gravados separados;
- `EMPRESA`: nome, empresa, contato, objetivo e serviço (os campos do formulário `/para-empresas`; conferir o código do site antes de fixar). O campo `contato` do site mistura e-mail e telefone: o servidor detecta o formato e grava no campo certo, para a deduplicação da D6 funcionar;
- `COMPRADOR_PARCEIRO`: os campos configurados na `Landing`.

Também: idempotência por `Idempotency-Key` + hash do conteúdo; anti-robô pela porta (D8); limite por IP e por chave (`LIMITE`); deduplicação na jornada e conta (D6); atribuição (`utm`, `fbclid`, `gclid`, `landingId`); aviso "possível mesmo contato" entre jornadas. **Numa só transação:** recibo, lead, atribuição, responsável, tarefa, histórico e evento `LeadRecebido` no outbox.

**Interfaces:** consome `Catalogo.resolverChave` (B) e `Distribuicao.atribuir` (E); produz `ReceberLead(comando{chaveFormulario, idempotencia, dados, atribuicao, antiRobo}) -> Resultado<{protocolo}, ErroCaptacao>` e emite `LeadRecebido`. Contrato publicado em `packages/contracts` para o plano do site consumir.

- [ ] Testes (nomes do mestre, Foco nº 1 e nº 5 desta fase): `reenvio_mesma_idempotencia_nao_duplica`, `mesma_idempotencia_conteudo_diferente_conflito`, `reenvio_mesma_jornada_e_conta_vira_historico`, `mesmo_telefone_outra_jornada_cria_outro_registro_com_aviso`, `resposta_igual_para_contato_novo_ou_existente`, `sucesso_so_apos_commit`, `interesse_morno_gravado_separado_da_frente`, `atribuicao_gravada`, `chave_invalida_ou_inativa_rejeitada`, `antirobo_reprovado_rejeitado`, `limite_excedido_retorna_codigo_LIMITE`.
- [ ] Também: `aceite_pendente_recusado_em_producao` (D13), `mesmo_email_telefone_diferente_vira_historico` (D6), `contato_empresa_detecta_email_ou_telefone`, `adaptador_antirobo_de_teste_recusado_em_producao`, `porta_publica_nao_loga_dados_pessoais`, `cors_publico_recusa_origem_fora_da_lista`, `limite_usa_ip_do_forwarded_so_de_proxy_confiavel`.
- [ ] Integração com PostgreSQL: a transação grava lead + atribuição + tarefa + histórico + outbox, e uma falha no meio não deixa nada.
- [ ] Registrar.

## Tarefa G — Trabalho no lead (T1.6)

**Entrega:** API para mover etapa, notas, concluir a tarefa exigindo a próxima enquanto o lead estiver aberto, linha do tempo única, "minhas tarefas de hoje", aviso "possível mesmo contato" com link para o outro registro (sem fundir). Filtro de visibilidade no servidor: atendente vê só as filas da carteira dele; gestor de parceiro só as contas da carteira (D7); CEO vê tudo.

**Interfaces, produz:** `Tarefas.concluir(tarefaId, proxima{descricao, vencimento} | encerramento)`; `Linha.do(leadId) -> Item[]`; `Tarefas.minhasDoDia(usuario, instante)`; consultas paginadas da fila de leads com os filtros da T1.7.

- [ ] Testes (nomes do mestre, Foco nº 3 desta fase): `concluir_sem_proxima_em_lead_aberto_falha`, `lead_ganho_ou_perdido_nao_exige_proxima`, `linha_do_tempo_ordena_todos_os_tipos`, `atendente_nao_ve_lead_de_fila_alheia`, `minhas_tarefas_inclui_vencidas`.
- [ ] Também: `gestor_parceiro_nao_ve_conta_fora_da_carteira`, `gestor_parceiro_sem_conta_recebe_sem_permissao` (regra fail-closed da Fase 0), `lead_alheio_responde_nao_encontrado`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa H — Avisos internos e tempo real (T1.8)

**Entrega:** módulo `notificacoes` com o canal `CRM`: avisos gravados para `LeadAtribuido`, `PrazoEstourado` e lead na reserva, consumidos do outbox. WebSocket (D5) em `/api/crm/v1/tempo-real`: autenticação na primeira mensagem (prazo curto para chegar, senão fecha), checagem de origem contra `CRM_ORIGENS_PERMITIDAS`, perfil ativo relido no banco, batimento periódico, mensagens só com tipo e id opaco. `UsuarioDesativado` fecha as conexões do usuário. REST: listar avisos e marcar como lido. Também resolve o M8 restante da Fase 0: consulta dos eventos do outbox em `FALHOU`, só para o CEO.

**Interfaces, produz:** `Notificacoes.enviar(destino, modelo, dados)` com o canal `CRM` (os canais seguintes chegam em T3.5 e T4.6); `TempoReal.publicar(usuarioId, {tipo, id})`.

- [ ] Testes (nomes do mestre): `lead_atribuido_notifica_responsavel`, `prazo_estourado_notifica_gestor`, `falha_de_notificacao_nao_afeta_lead`.
- [ ] Também (Foco nº 4 desta fase): `websocket_recusa_token_na_url`, `websocket_sem_autenticacao_fecha_no_prazo`, `websocket_origem_fora_da_lista_recusada`, `desativar_usuario_fecha_conexoes`, `mensagem_tempo_real_sem_dado_pessoal`, `outbox_falhou_so_ceo_consulta`.
- [ ] FALHA → implementar → PASSA → registrar.

## Tarefa I — Telas de configuração (parte da T1.7)

**Entrega:** React Router no `apps/crm`; menu lateral por perfil; telas de catálogo (contas, ofertas, campanhas, nichos, landings, chaves com o botão ativar e o erro `FILA_SEM_RESPONSAVEL` legível), filas (carteira, horários, prazo, auto-redistribuição), funis e etapas, e vínculo de contas ao gestor de parceiro no cadastro de usuários. Formulários com validação Zod do `packages/contracts`.

- [ ] Testes de componente: `ativar_chave_mostra_erro_sem_responsavel`, `fila_sem_prazo_mostra_bloqueio`, `menu_mostra_configuracao_so_para_ceo`.
- [ ] BrowserOS neo (1280 e 1440, contra os containers): passos 1 a 3 do roteiro (criar a chave, ativar bloqueado, ativar). Foco visível e console sem erros.
- [ ] `guardiao-da-marca` e registro.

## Tarefa J — Telas de operação (parte da T1.7)

**Entrega:** fila por jornada com TanStack Table e os filtros do mestre (jornada, conta, campanha, nicho, etapa, responsável, prazo estourado, morno); ficha do lead (dados, atribuição, funil, linha do tempo, tarefa, aviso "possível mesmo contato"); minhas tarefas; fila de reserva visível para o CEO; sino de avisos ligado ao WebSocket (reconexão com espera crescente; sem token na URL).

- [ ] Testes de componente: `fila_filtra_por_prazo_estourado`, `concluir_tarefa_exige_proxima_na_tela`, `aviso_novo_aparece_sem_recarregar` (WebSocket simulado).
- [ ] BrowserOS neo: passos 4 a 7 do roteiro, com o lead enviado por `curl` à porta pública (chave de teste do seed, anti-robô de teste). Conferir que o aviso chega sem recarregar.
- [ ] `guardiao-da-marca` e registro.

## Tarefa K — Painel inicial: funil e equipe (T1.9)

**Entrega:** módulo `painel` com as visões `painel.funil` e `painel.equipe` (views SQL no schema `painel`, lidas por consultas próprias). Funil por jornada, conta, nicho e campanha, por período e comparado ao anterior; tempo até o primeiro contato (horário útil); leads parados; tarefas atrasadas; desempenho por atendente. Cada KPI mostra a definição e a fonte ao passar o mouse e no foco do teclado. Gestor de parceiro vê só as contas da carteira (D7). Gráficos com Recharts nas cores dos tokens (sem gradiente).

- [ ] Testes com dados fixos (nomes do mestre): `conversao_usa_categoria_base`, `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`, `tempo_primeiro_contato_em_horario_util`, `kpi_tem_definicao`.
- [ ] Também: `painel_gestor_parceiro_filtrado_pela_carteira`, e regra no teste de arquitetura `painel_nao_importa_casos_de_uso_de_outros_modulos`.
- [ ] BrowserOS neo: o painel com os leads do roteiro; tooltip de definição acessível pelo teclado.
- [ ] `guardiao-da-marca`, `revisor-seguranca` e registro.

## Tarefa L — Fechamento

- [ ] `AGENTS.md` (estado, comandos do Docker), `docs/02-stack.md` (versões novas), `docs/03-arquitetura.md` (módulos novos), `docs/09-contratos-api-e-seguranca.md` (porta pública, WebSocket), `docs/11-ambiente-e-deploy.md`, `docs/pendencias.md` (feriados, M5 e M8 resolvidos, novas dívidas).
- [ ] `progress.md`: implementado, validado no BrowserOS neo (em texto), **não validado**, desvios e a justificativa de cada dependência nova.
- [ ] `pnpm turbo run lint typecheck test build` e `pnpm audit --audit-level high` verdes.
- [ ] Revisão final do branch (Opus) e uma rodada única de correções.
- [ ] Push do branch e PR para a `main`, com autorização.

## Validação (resumo)

| O quê | Como |
| --- | --- |
| Testes | `pnpm turbo run lint typecheck test build` (os de integração usam o `crm_teste` do container `db`) |
| Ambiente | `pnpm dev:up` e `docker compose ps` com quatro serviços saudáveis |
| Porta pública | `curl -X POST http://127.0.0.1:3333/api/publico/v1/leads` com chave e anti-robô de teste; repetir com a mesma `Idempotency-Key` |
| Navegador | BrowserOS neo em `http://127.0.0.1:5280`, 1280 e 1440, roteiro da T1.7 completo |

## Riscos e reversão

| Risco | Mitigação |
| --- | --- |
| `node_modules` montado do macOS quebrar dependências nativas no Linux do container | `node_modules` em volume nomeado por serviço; instalação dentro do container |
| Recarga automática não detectar mudanças pelo volume no macOS | Polling no Vite e no tsx watch, se preciso (registrar no relatório) |
| Rodízio com corrida entre dois leads simultâneos | Ponteiro travado na transação (`SELECT … FOR UPDATE`) e teste de concorrência |
| WebSocket vazar dado ou manter sessão de desativado | Só tipo e id no canal; fechamento por evento; testes do Foco nº 4 |
| Fase grande (12 tarefas) | Uma tarefa por vez, revisão entre elas; o PR só no fim |

**Reversão:** tudo fica no branch `fase-1-captura-fila`. As migrations novas são aditivas (schemas novos); descartar o branch e recriar o banco de desenvolvimento (`pnpm dev:down` + apagar o volume `crm_pg`, só com autorização) volta ao estado da Fase 0.

## Pedido original

> "Troquei, pode começar" — início do plano da Fase 1 (Captura e fila), a partir do plano mestre. Decisões tomadas pelo usuário em 03/12/2026 nas duas rodadas de perguntas: T1.1 a T1.9 aqui e a T1.10 num plano do Site-Mosaico escrito por um subagente Opus; desenvolvimento local em Docker ("os localhosts tem que ser no Docker local, junto com o banco … coloque no docker a api e o web"), modo de desenvolvimento com código montado; horários e prazo configuráveis na tela sem padrão; anti-robô por porta e adaptador de teste; duplicidade por telefone ou e-mail; avisos por WebSocket já na Fase 1; gestor de parceiro com vínculo no cadastro e filtro.
