# CRM Operação Mosaico — Plano de implementação (mestre)

> **Nota (06/12/2026):** no CRM, Work Sans e Phosphor foram substituídos por Geist e Lucide (DEFINIDO pelo usuário; ver `docs/adr-001-stack.md`). O texto abaixo é o original.

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar tarefa por tarefa. Os passos usam caixas `- [ ]`.
>
> **Plano mestre sem tecnologia (DEFINIDO pelo usuário):**
> - Este plano fixa o **quê** de cada tarefa: casos de uso, regras, nomes do domínio e testes de aceitação.
> - Não fixa linguagem, framework, ORM, arquivos nem hospedagem.
> - A **Tarefa 0.1** decide a stack. Depois dela, cada fase vira um plano detalhado `plans/plan-NNN-<fase>.md` dentro do produto (metodologia SDD do workspace), com arquivos, assinaturas na linguagem escolhida e comandos de teste.
> - Os nomes, as regras e os testes daqui são o contrato desses planos.

**Objetivo:** um CRM com banco PostgreSQL único que recebe os leads de todas as frentes da Mosaico e põe a operação inteira num lugar só:
- recebe afiliados, empresas, compradores de parceiros, ECOA e Lead Ads;
- distribui e acompanha o atendimento, inclusive pelo WhatsApp;
- dá aos parceiros um portal;
- mostra ao CEO funil, equipe, dinheiro e marketing.

**Arquitetura:**
- monólito modular com **Arquitetura Limpa**;
- módulos por contexto de negócio, um schema por módulo no mesmo PostgreSQL;
- eventos internos via outbox e um executor de tarefas em segundo plano;
- três frentes: CRM interno, Portal do cliente e Publicador de landings.

**Stack:** a decidir na Tarefa 0.1, partindo da do `../../Site-Mosaico/` (DEFINIDO). Já nomeados pelo usuário:
- PostgreSQL;
- Clerk (portal);
- Z-API (WhatsApp);
- Cloudflare (domínios);
- Work Sans;
- Phosphor Icons duotone.

**Spec:** `docs/spec.md` (aprovado em 02/12/2026). Quem executa lê os dois.

## Restrições globais

Valem para toda tarefa, copiadas do spec e das regras do workspace.

- **Jornadas separadas:**
  - `AFILIADO`, `EMPRESA` e `COMPRADOR_PARCEIRO` são entidades distintas no mesmo banco;
  - nenhuma fusão automática entre jornadas;
  - métricas sempre separadas por jornada.
- **Arquitetura Limpa:**
  - o domínio não importa banco, HTTP, Clerk, Z-API, Meta nem e-mail;
  - toda integração externa é um adaptador atrás de uma porta;
  - os casos de uso são testáveis com repositórios em memória.
- **Fronteira entre módulos:** um módulo não lê tabelas de outro. Só usa a interface pública ou um evento. O Painel lê visões de leitura.
- **Não inventar dados:** nenhum preço, comissão, prazo, contato, CNPJ ou número vem preenchido. Use `[PENDENTE]` em seeds e textos.
- **Venda:** só existe com registro explícito de quem tem autoridade. Proposta enviada, clique ou cadastro não é venda.
- **Isolamento do parceiro:** toda leitura ou escrita do portal é filtrada pela conta, no servidor. O papel e o escopo vêm do CRM, nunca do Clerk nem do cliente.
- **Dados pessoais:**
  - nunca em logs técnicos nem em parâmetros de URL;
  - nenhum endpoint público lista leads ou revela se um contato existe.
- **Erros:** código estável, mensagem segura e `requestId`. Distinguir validação, sem sessão, sem permissão, conflito, limite e indisponível.
- **Marca:**
  - Work Sans auto-hospedada;
  - `#F25017` para a ação principal, o ativo e o foco; `#FB8627` e tints para destaque suave;
  - cores de status como tokens funcionais com contraste AA;
  - proibidos neon, ciano, roxo e gradientes;
  - logo só pelos SVGs oficiais de `../../marca/logotipos/`, sobre laranja ou grafite.
- **Ícones:** Phosphor, peso duotone.
- **Dependências:** versão exata, publicada há pelo menos 2 semanas, com justificativa no `progress.md` do produto.
- **Ações externas** só com autorização expressa na conversa: deploy, DNS/Cloudflare, Clerk/Z-API/Meta de produção, commits, push, recursos em nuvem.
- **WhatsApp:** um número; nunca disparo em massa.
- **Validação no navegador:** BrowserOS neo, não Playwright (memória do usuário).
- **Fase pronta** = funcionando em local/homologação com dados de teste. Produção é passo separado, que exige o aceite LGPD aprovado, a hospedagem, o domínio e o anti-robô.

## Foco de revisão

Os cinco casos que o spec implica e que mais machucam se quebrarem. Cada um tem o teste na tarefa dona.

1. **Parceiro A pede um lead ou métrica do parceiro B** (trocando o id na URL ou na requisição). Esperado: resposta "não encontrado", sem revelar que existe. Teste em **T3.2**.
2. **Clique duplo, reenvio, ou o mesmo telefone em duas jornadas.** Esperado:
   - um único lead na mesma jornada e conta, com o reenvio no histórico;
   - em jornadas diferentes, dois registros e o aviso "possível mesmo contato".

   Teste em **T1.4**.
3. **Lead chega às 22h de sábado, ou ninguém da fila está disponível.** Esperado:
   - o lead é aceito, nunca recusado;
   - vai para a fila de reserva se ninguém estiver disponível;
   - o prazo começa no próximo expediente.

   Teste em **T1.5**.
4. **Alguém pergunta ao bot "quanto eu ganho de comissão?"** e isso não está na base. Esperado: o bot não responde com número, passa ao humano e registra a pergunta sem resposta. Teste em **T4.4**.
5. **Parceiro de nível 1 recebe o aviso de lead novo por e-mail ou WhatsApp.** Esperado: o aviso não traz nome, telefone nem e-mail do lead. Teste em **T3.5** e **T4.6**.

## Linguagem do domínio (nomes usados em todas as tarefas)

| Nome | Significado |
| --- | --- |
| `Conta` | Dono comercial no catálogo: `PARCEIRO` (Canella, AVENOS, Free, Rádio 88, Bravite) ou `INTERNA` (Mosaico, sem portal) |
| `Oferta` | O que a conta vende (ex.: "Contabilidade", "Renda Mosaico", "Diagnóstico de vendas") |
| `Campanha` | Campanha do catálogo; pode ter `vinculosMeta[]` |
| `Nicho` | Público da campanha (ex.: "Dentistas") |
| `Landing` | Página com `subdominio`, `chaveFormulario` e `configMedicao` |
| `ChaveFormulario` | Identifica a origem de um envio. Define `jornada`, `contaId`, `ofertaId`, `campanhaId?`, `nichoId?` e `filaId`. Estado `INATIVA` ou `ATIVA` |
| `Jornada` | `AFILIADO` \| `EMPRESA` \| `COMPRADOR_PARCEIRO` |
| `Lead` | Registro de atendimento numa jornada (`LeadAfiliado`, `LeadEmpresa`, `LeadComprador`, com base comum de atendimento) |
| `Atribuicao` | `origem`, `utm{source,medium,campaign,content,term}`, `fbclid?`, `gclid?`, `landingId?` |
| `Fila` / `Carteira` | A fila agrupa leads por jornada/conta. A carteira define os atendentes que entram no rodízio da fila |
| `FilaReserva` | Fila do gestor geral, para quando ninguém está disponível |
| `Funil` / `Etapa` | Etapas configuráveis, cada uma com `categoriaBase` ∈ `NOVO` \| `EM_ANDAMENTO` \| `GANHO` \| `PERDIDO` |
| `Tarefa` | Próxima ação com `vencimento`. Todo lead aberto tem exatamente uma tarefa aberta do tipo `PROXIMA_ACAO` ou `ACOMPANHAMENTO` |
| `Entrega` | Passagem do `LeadComprador` ao parceiro. A partir dela, `controleEtapa = PARCEIRO` (nível 3) |
| `NivelPortal` | `1_AGREGADO` \| `2_LISTA` \| `3_STATUS` |
| `Venda` | Origem `PORTAL` \| `GESTOR` \| `CONTRATO_SERVICO` \| `SISTEMA_COMERCIAL`, com `valor`, `contaId` e `afiliadoId?` |
| `RegraComissao` | Versionada, por conta/oferta e papel |
| Eventos | `LeadRecebido`, `LeadAtribuido`, `PrazoEstourado`, `LeadEntregue`, `EtapaAlterada`, `VendaRegistrada`, `AfiliadoAprovado`, `MensagemRecebida` |

---

## Fase 0 — Fundação

### Tarefa 0.1: Produto e decisão de stack

**Entrega:**
- pasta do produto criada com `/novo-produto CRM Operacao Mosaico` → `Produtos-Mosaico/CRM-Operacao-Mosaico/`, com CLAUDE.md, AGENTS.md, docs/, plans/ e progress.md;
- `docs/adr-001-stack.md` aprovado pelo usuário.

**Interfaces:** nenhuma de código. Este plano está em `plans/plan-001-plano-mestre.md`, o spec em `docs/spec.md` e o ADR em `docs/adr-001-stack.md`.

- [ ] Criar o produto com `/novo-produto`. Mover para lá este plano e o spec, deixando um ponteiro no lugar antigo.
- [ ] Escrever o ADR de stack partindo do `../../Site-Mosaico/docs/02-stack.md` e do `backend-planejado.md` §1. O ADR decide:
  - linguagem e framework de API;
  - ORM/migrations;
  - executor de tarefas e outbox;
  - frente do CRM e do portal (um app com duas áreas ou dois apps);
  - publicador de landings;
  - provedor de IA do bot;
  - hospedagem de homologação;
  - estratégia de testes (unitário com repositório em memória, integração com PostgreSQL real, E2E no BrowserOS neo).
- [ ] Apresentar o ADR ao usuário e registrar a aprovação no `progress.md`. **Gate: nada de código antes disso.**
- [ ] Gerar `plans/plan-002-fase-0-fundacao.md` com arquivos e comandos concretos para as tarefas 0.2 a 0.5.

### Tarefa 0.2: Esqueleto modular com fronteiras verificadas

**Entrega:**
- estrutura com os módulos `acesso`, `captacao`, `atendimento`, `afiliados`, `parceiros`, `catalogo`, `marketing`, `vendas`, `notificacoes` e `painel`;
- cada um com as camadas `dominio`, `casos-de-uso`, `adaptadores` e `entrada`;
- um teste de arquitetura que falha quando alguém viola a regra.

**Interfaces:** produz a convenção de pastas e o teste `arquitetura.respeita-dependencias`, que os planos seguintes usam.

- [ ] Escrever o teste de arquitetura. Ele falha se:
  - (a) `dominio` importa algo fora do próprio domínio ou do kernel;
  - (b) `casos-de-uso` importa `adaptadores`;
  - (c) um módulo importa as camadas internas de outro.
- [ ] Rodar o teste contra um módulo de exemplo com uma violação proposital → deve FALHAR.
- [ ] Remover a violação e criar o esqueleto vazio dos módulos.
- [ ] Rodar o teste → PASSA. Ligar no comando de teste padrão do projeto.
- [ ] Registrar no `progress.md` (commit só com autorização).

### Tarefa 0.3: Kernel compartilhado e outbox

**Entrega:**
- IDs opacos;
- porta `Relogio` (agora injetável);
- `Resultado<Ok, Erro>` com códigos estáveis;
- `EventoDeDominio`;
- `UnidadeDeTrabalho` (transação);
- outbox com executor.

**Interfaces, produz:**
- `UnidadeDeTrabalho.executar(fn) -> Resultado`;
- `Outbox.registrar(evento)`, só dentro de uma unidade de trabalho;
- `Executor.processarPendentes()`;
- `Relogio.agora()`.

- [ ] Testes do outbox, com PostgreSQL real:
  - `evento_some_junto_com_rollback`: a unidade falha → nenhum evento registrado;
  - `evento_processado_uma_vez`: dois executores concorrentes → o manipulador roda uma vez;
  - `falha_com_backoff`: o manipulador falha 3 vezes → tentativas espaçadas, depois estado `FALHOU`, inspecionável;
  - `sem_fire_and_forget`: nenhum envio externo acontece dentro da transação.
- [ ] Rodar → FALHA.
- [ ] Implementar o kernel e o outbox.
- [ ] Rodar → PASSA. Registrar no `progress.md`.

### Tarefa 0.4: Acesso interno e auditoria

**Entrega:**
- perfis `CEO`, `GESTOR_PARCEIRO`, `GESTOR_AFILIADOS` e `ATENDENTE`, com capacidades;
- verificação no servidor;
- trilha de auditoria;
- convite de usuário interno pelo CEO.

**Interfaces, produz:**
- `Acesso.exigir(usuario, capacidade, escopo?) -> Resultado`;
- `Auditoria.registrar(ator, acao, alvo)`, sem dados pessoais no texto livre;
- `Usuario{id, perfil, contasNaCarteira[], ativo}`.

- [ ] Testes:
  - `atendente_nao_configura_catalogo`;
  - `gestor_parceiro_so_ve_suas_contas`;
  - `papel_do_cliente_ignorado` (um papel enviado pelo cliente não muda nada);
  - `usuario_inativo_negado`;
  - `toda_alteracao_auditada`;
  - `conta_de_portal_nao_entra_no_crm`.
- [ ] Rodar → FALHA → implementar casos de uso e adaptador de identidade (o ADR escolhe o provedor) → PASSA.
- [ ] Registrar no `progress.md`.

### Tarefa 0.5: Design system do CRM e casca do app

**Entrega:**
- tokens de cor e tipografia (Work Sans);
- ícones Phosphor duotone;
- botões primário, secundário, ghost e destrutivo, com foco visível;
- tabela, filtro, painel lateral, badge de etapa e estados vazio/carregando/erro;
- casca com menu lateral e área do logo sobre laranja ou grafite;
- tela de entrada do CRM.

**Interfaces, produz:** os componentes base que as telas das fases seguintes usam.

- [ ] Testes:
  - `contraste_AA_dos_tokens` (texto, botões e status sobre os fundos usados);
  - `nenhuma_cor_proibida` (varredura dos tokens);
  - `foco_visivel_em_todos_os_botoes`.
- [ ] Implementar os tokens e componentes → testes PASSAM.
- [ ] Validar a casca no BrowserOS neo em 1280, 1440 e 768.
- [ ] Rodar o subagente `guardiao-da-marca`. Registrar no `progress.md` o que foi e o que não foi validado.

---

## Fase 1 — Captura + fila (primeira entrega ponta a ponta; DEFINIDO)

> Antes de começar: gerar `plans/plan-003-fase-1-captura-fila.md` com os detalhes na stack aprovada.

### Tarefa 1.1: Catálogo mínimo e chaves de formulário

**Entrega:**
- CRUD de `Conta`, `Oferta`, `Campanha`, `Nicho`, `Landing` e `ChaveFormulario`;
- seed com a conta `INTERNA` "Mosaico", com as ofertas "Renda Mosaico" (`AFILIADO`) e os cinco serviços (`EMPRESA`): Diagnóstico de vendas, Geração de leads, Consultoria comercial, Operação de vendas, Palestras comerciais;
- contas `PARCEIRO` com os nomes do ECOSSISTEMA.md e todos os outros campos `[PENDENTE]`.

**Interfaces, produz:**
- `Catalogo.resolverChave(chave) -> {jornada, contaId, ofertaId, campanhaId?, nichoId?, filaId} | ChaveInvalida | ChaveInativa`;
- `Catalogo.ativarChave(chaveId)`.

- [ ] Testes:
  - `ativar_chave_sem_responsavel_ativo_falha` (erro `FILA_SEM_RESPONSAVEL`);
  - `ativar_chave_com_fila_ok`;
  - `chave_inativa_nao_resolve`;
  - `conta_interna_nao_tem_portal`;
  - `jornada_da_oferta_define_jornada_da_chave`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.2: Filas, carteiras, disponibilidade e horários

**Entrega:**
- `Fila` (jornada + contas);
- `Carteira` (atendentes da fila);
- interruptor de disponibilidade do atendente;
- horário de trabalho por atendente e horário de atendimento por fila;
- `FilaReserva` única, do CEO;
- prazo de primeiro contato por fila (valor `[PENDENTE]`, configurável e sem padrão inventado: a fila não ativa sem ele).

**Interfaces, produz:**
- `Filas.atendentesDisponiveis(filaId, instante) -> Usuario[]`;
- `Horario.proximoInstanteUtil(filaId, instante)`;
- `Horario.somarPrazoUtil(filaId, inicio, duracao) -> vencimento`.

- [ ] Testes:
  - `indisponivel_por_interruptor`;
  - `indisponivel_fora_do_horario_dele`;
  - `prazo_util_atravessa_fim_de_semana` (sex 17h50 + 30 min úteis, expediente 8h–18h seg–sex → seg 8h20);
  - `fila_sem_prazo_nao_ativa`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.3: Funis e etapas

**Entrega:**
- funil padrão editável;
- funil próprio por conta/campanha, copiado do padrão;
- toda etapa com `categoriaBase`;
- perder exige motivo.

**Interfaces, produz:**
- `Funis.funilDe(lead) -> Funil`;
- `Etapas.mover(lead, etapaId, ator, motivo?)`, que emite `EtapaAlterada`.

- [ ] Testes:
  - `etapa_sem_categoria_invalida`;
  - `perder_sem_motivo_falha`;
  - `funil_proprio_tem_precedencia_sobre_padrao`;
  - `excluir_etapa_com_leads_exige_destino`;
  - `metricas_agrupam_por_categoria_base`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.4: Receber lead (porta pública)

**Entrega:** o caso de uso `ReceberLead` e o endpoint público.

**Validação do conteúdo, por jornada:**
- `AFILIADO`: o contrato de `../../Site-Mosaico/apps/web/src/features/intake/schema.ts`, incluindo `interesse{produto, origem:"seu-produto", em}` e `frente`;
- `EMPRESA`: os campos do formulário `/para-empresas` (nome, empresa, contato, objetivo, serviço);
- `COMPRADOR_PARCEIRO`: os campos configurados da landing.

**Também:**
- idempotência por chave do cliente + hash do conteúdo;
- verificação anti-robô (porta; adaptador de teste identificado);
- limite por origem;
- deduplicação dentro da jornada e conta;
- atribuição;
- aviso entre jornadas.

**Interfaces:**
- consome `Catalogo.resolverChave` (T1.1) e `Distribuicao.atribuir` (T1.5);
- produz `ReceberLead(comando{chaveFormulario, idempotencia, dados, atribuicao, antiRobo}) -> Resultado<{protocolo}, ErroCaptacao>` e emite `LeadRecebido`.

- [ ] Testes (Foco de revisão nº 2):
  - `reenvio_mesma_idempotencia_nao_duplica` (2 chamadas iguais → 1 lead e o mesmo protocolo);
  - `mesma_idempotencia_conteudo_diferente_conflito`;
  - `reenvio_mesma_jornada_e_conta_vira_historico` (mesmo telefone, mesma conta, idempotência nova → 1 lead com 2 entradas no histórico);
  - `mesmo_telefone_outra_jornada_cria_outro_registro_com_aviso` (`possivelMesmoContato = true` nos dois);
  - `resposta_igual_para_contato_novo_ou_existente`;
  - `sucesso_so_apos_commit` (falha na gravação → erro, e nenhum evento);
  - `interesse_morno_gravado_separado_da_frente`;
  - `atribuicao_gravada` (utm, fbclid, gclid, landingId);
  - `chave_invalida_ou_inativa_rejeitada`;
  - `antirobo_reprovado_rejeitado`;
  - `limite_excedido_retorna_codigo_LIMITE`.
- [ ] FALHA → implementar → PASSA.
- [ ] Teste de integração com PostgreSQL: transação com lead + atribuição + tarefa + histórico + outbox.
- [ ] Registrar.

### Tarefa 1.5: Distribuição, prazos e alertas

**Entrega:**
- rodízio dentro da carteira;
- fallback para a `FilaReserva`;
- tarefa `PROXIMA_ACAO` inicial com vencimento útil;
- verificador periódico de prazo, que emite `PrazoEstourado`;
- redistribuição manual pelo gestor;
- opção por fila de redistribuição automática, desligada por padrão.

**Interfaces, produz:**
- `Distribuicao.atribuir(lead, instante) -> {responsavelId, filaUsada}`;
- `Distribuicao.redistribuir(leadId, novoResponsavelId, gestor)`;
- `Prazos.verificar(instante)`.

- [ ] Testes (Foco de revisão nº 3):
  - `rodizio_alterna_entre_disponiveis_da_carteira` (A, B, A, B);
  - `atendente_fora_da_carteira_nunca_recebe`;
  - `ninguem_disponivel_vai_para_reserva_e_alerta_gestor`;
  - `lead_as_22h_de_sabado_prazo_comeca_segunda_8h`;
  - `prazo_estourado_alerta_atendente_e_gestor`;
  - `auto_redistribuicao_desligada_nao_move`;
  - `auto_redistribuicao_ligada_move_para_proximo`;
  - `redistribuir_preserva_historico`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.6: Trabalho no lead

**Entrega:**
- mover etapa;
- notas;
- concluir a tarefa exigindo a próxima, enquanto o lead estiver aberto;
- linha do tempo única;
- "minhas tarefas de hoje";
- aviso "possível mesmo contato" com link para o outro registro, sem fundir.

**Interfaces, produz:**
- `Tarefas.concluir(tarefaId, proxima{descricao, vencimento} | encerramento)`;
- `Linha.do(leadId) -> Item[]`;
- `Tarefas.minhasDoDia(usuario, instante)`.

- [ ] Testes:
  - `concluir_sem_proxima_em_lead_aberto_falha`;
  - `lead_ganho_ou_perdido_nao_exige_proxima`;
  - `linha_do_tempo_ordena_todos_os_tipos`;
  - `atendente_nao_ve_lead_de_fila_alheia`;
  - `minhas_tarefas_inclui_vencidas`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.7: Telas do CRM (Fase 1)

**Entrega:**
- fila por jornada, com filtros: jornada, conta, campanha, nicho, etapa, responsável, prazo estourado, morno;
- ficha do lead: dados, atribuição, funil, linha do tempo, tarefa;
- minhas tarefas;
- configuração de catálogo, filas e funis;
- a fila de reserva visível para o CEO.

**Interfaces:** consome os casos de uso de T1.1 a T1.6 e os componentes de T0.5.

- [ ] Validar no BrowserOS neo, em 1280 e 1440, o roteiro:
  1. criar a chave;
  2. tentar ativar sem responsável (bloqueado);
  3. ativar;
  4. enviar um lead de teste;
  5. o lead aparece na fila certa, com dono e prazo;
  6. mover etapa;
  7. concluir a tarefa criando a próxima.
- [ ] Rodar o `guardiao-da-marca`. Registrar o validado e o não validado.

### Tarefa 1.8: Avisos internos

**Entrega:** notificações dentro do CRM para `LeadAtribuido`, `PrazoEstourado` e lead na reserva, consumidas do outbox.

**Interfaces:** produz `Notificacoes.enviar(destino, modelo, dados)`, com o canal `CRM`; os canais seguintes chegam em T3.5 e T4.6.

- [ ] Testes:
  - `lead_atribuido_notifica_responsavel`;
  - `prazo_estourado_notifica_gestor`;
  - `falha_de_notificacao_nao_afeta_lead`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 1.9: Painel inicial (funil e equipe)

**Entrega:** visões de leitura com:
- funil por jornada/conta/nicho/campanha, por período e comparado ao anterior;
- tempo até o primeiro contato;
- leads parados;
- tarefas atrasadas;
- desempenho por atendente.

Cada KPI mostra a definição e a fonte.

**Interfaces:** produz as visões `painel.funil` e `painel.equipe`, que o portal reaproveita filtradas por conta em T3.4.

- [ ] Testes com dados fixos:
  - `conversao_usa_categoria_base` (funis diferentes somam certo);
  - `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`;
  - `tempo_primeiro_contato_em_horario_util`;
  - `kpi_tem_definicao`.
- [ ] FALHA → implementar → PASSA → validar a tela no BrowserOS neo → registrar.

### Tarefa 1.10: Site Mosaico enviando ao CRM (homologação)

**Entrega:**
- os formulários da Renda Mosaico e de `/para-empresas` enviam ao `ReceberLead` de homologação, com chave, idempotência, UTMs, fbclid/gclid e o sinal `interesse`;
- erro e retentativa amigáveis.

Mexe no `../../Site-Mosaico/`, então segue as regras dele: plano próprio `../../Site-Mosaico/plans/plan-007-...`, testes do site, BrowserOS neo e o subagente `revisor-seguranca`.

**Interfaces:** consome o contrato de T1.4.

- [ ] Testes do site:
  - `envio_inclui_idempotencia_estavel_no_reenvio`;
  - `clique_duplo_envia_uma_vez`;
  - `erro_da_api_mostra_retentar_sem_perder_dados`;
  - `nada_pessoal_vai_para_track`.
- [ ] Validação E2E no BrowserOS neo:
  - "Quero indicar" da Canella → o lead aparece no CRM como `AFILIADO` morno, com a frente;
  - `/para-empresas/geracao-de-leads` → o lead aparece como `EMPRESA`, com o serviço.
- [ ] Atualizar `../../Site-Mosaico/docs/backend-planejado.md` e os dois `progress.md`. **Produção fora desta tarefa.**

---

## Fase 2 — Afiliados

> Gerar `plans/plan-004-fase-2-afiliados.md`.

### Tarefa 2.1: Ficha e critérios de avaliação

**Entrega:**
- ficha do `LeadAfiliado`, com dados do formulário, `interesse` e `frente`;
- critérios do checklist editáveis pelo gestor de afiliados.

Nenhum critério real vem pré-preenchido: o seed traz só exemplos marcados `EXEMPLO FICTÍCIO`, desligados.

**Interfaces, produz:** `Criterios.listar()`, `Avaliacao.marcar(leadId, criterioId, valor, ator)`.

- [ ] Testes:
  - `so_gestor_afiliados_ou_ceo_edita_criterios`;
  - `critério_desativado_nao_aparece_em_nova_avaliacao_mas_fica_no_historico`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 2.2: Nota automática explicável

**Entrega:**
- nota inicial calculada por uma regra configurável (pesos por resposta, mais o bônus "morno");
- a ficha mostra a nota decomposta;
- a regra é versionada.

**Interfaces, produz:** `Nota.calcular(lead, versaoRegra) -> {total, parcelas[]}`.

- [ ] Testes:
  - `morno_soma_bonus_configurado`;
  - `mudar_regra_nao_altera_notas_antigas`;
  - `nota_decomposta_soma_total`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 2.3: Entrevista, decisão e direcionamento

**Entrega:**
- registro da entrevista;
- decisão `APROVAR`, `RECUSAR` (motivo obrigatório) ou `PEDIR_COMPLEMENTO`;
- ao aprovar, escolher as frentes (contas `PARCEIRO`).

**Interfaces, produz:** `Afiliados.decidir(leadId, decisao, frentes[], motivo?)`, que emite `AfiliadoAprovado`.

- [ ] Testes:
  - `aprovar_sem_frente_falha`;
  - `recusar_sem_motivo_falha`;
  - `aprovado_fica_aguardando_liberacao`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 2.4: Liberação no Sistema Comercial (manual)

**Entrega:**
- estado `AGUARDANDO_LIBERACAO` → `LIBERADO`, com confirmação do admin (quem e quando);
- porta `SistemaComercial` com adaptador manual, que só registra.

A automação fica para T7.4.

**Interfaces, produz:** `Afiliados.confirmarLiberacao(leadId, admin)`, `SistemaComercial.liberarAfiliado(afiliado)` (adaptador manual).

- [ ] Testes:
  - `so_admin_confirma`;
  - `liberacao_auditada`;
  - `nenhuma_chamada_externa_no_adaptador_manual`.
- [ ] FALHA → implementar → PASSA.
- [ ] Telas da Fase 2 no BrowserOS neo → registrar.

### Tarefa 2.5: Painel de afiliados

**Entrega:** cadastros, em avaliação, aprovados e recusados, tempo de avaliação, mornos vs. frios, por período.

- [ ] Testes com dados fixos:
  - `tempo_de_avaliacao_do_recebimento_a_decisao`;
  - `mornos_contados_pelo_sinal_interesse`.
- [ ] FALHA → implementar → PASSA → validar → registrar.

---

## Fase 3 — Portal do parceiro

> Gerar `plans/plan-005-fase-3-portal.md`.

### Tarefa 3.1: Contas de portal (Clerk)

**Entrega:**
- uma conta de portal por `Conta PARCEIRO`, criada e liberada ou bloqueada pelo admin no CRM;
- login pelo Clerk (adaptador);
- o vínculo conta Clerk → `Conta` e o `NivelPortal` ficam no CRM;
- espaço do portal separado do CRM interno.

**Interfaces, produz:** `Portal.sessao(tokenClerk) -> {contaId, nivel} | NEGADO`, `Portal.liberar(contaId, admin)`, `Portal.bloquear(contaId, admin)`.

- [ ] Testes:
  - `conta_bloqueada_negada_mesmo_com_login_valido`;
  - `conta_interna_nao_pode_ter_portal`;
  - `nivel_vem_do_crm_nao_do_token`;
  - `sessao_portal_nao_acessa_rotas_do_crm`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 3.2: Política de acesso por nível

**Entrega:** cada consulta e ação do portal passa por `PoliticaPortal`:
- nível 1: só agregados;
- nível 2: agregados + lista de leads, somente leitura;
- nível 3: idem + atualizar status dos leads entregues.

**Interfaces, produz:** `PoliticaPortal.filtrar(sessao, consulta)` e `PoliticaPortal.permitir(sessao, acao, alvo)`.

- [ ] Testes (Foco de revisão nº 1):
  - `parceiro_A_pedindo_lead_de_B_recebe_nao_encontrado`;
  - `parceiro_A_pedindo_metrica_de_B_recebe_nao_encontrado`;
  - `nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta`;
  - `nivel2_nao_altera`;
  - `nivel3_altera_so_lead_entregue_a_ele`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 3.3: Entrega ao parceiro e status pelo parceiro

**Entrega:**
- ação `entregarAoParceiro(leadId)` com `controleEtapa = PARCEIRO` (nível 3);
- tarefa do responsável Mosaico vira `ACOMPANHAMENTO`;
- parceiro de nível 3 move a etapa e marca venda com valor (gera `Venda` origem `PORTAL`);
- gestor corrige com motivo auditado;
- níveis 1 e 2: a Mosaico registra o andamento.

**Interfaces:**
- consome `Etapas.mover` (T1.3);
- produz `Entrega.entregar(leadId, ator)`, `Portal.moverEtapa(sessao, leadId, etapaId)` e `Portal.registrarVenda(sessao, leadId, valor)`, que emite `VendaRegistrada`.

- [ ] Testes:
  - `apos_entrega_atendente_nao_move_etapa_nivel3`;
  - `gestor_corrige_com_motivo_auditado`;
  - `tarefa_vira_acompanhamento`;
  - `venda_portal_exige_valor`;
  - `proposta_nao_conta_como_venda`;
  - `nivel1e2_mosaico_continua_movendo`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 3.4: Telas do portal

**Entrega:**
- landings ativas com acessos (fica vazio até a Fase 5);
- leads por período/nicho/campanha;
- funil;
- vendas;
- reaproveita `painel.funil`, filtrado pela política.

- [ ] Validação no BrowserOS neo com três contas de teste (níveis 1, 2 e 3): cada uma vê exatamente o seu nível e nada de outra conta.
- [ ] Rodar o `guardiao-da-marca`. Registrar.

### Tarefa 3.5: Avisos ao parceiro (portal e e-mail)

**Entrega:**
- aviso de lead novo ou entregue no portal e por e-mail (adaptador de e-mail; o provedor vem do ADR);
- modelos versionados, revisados pela marca;
- conteúdo cortado conforme o nível.

**Interfaces:** amplia `Notificacoes.enviar` com os canais `PORTAL` e `EMAIL`.

- [ ] Testes (Foco de revisão nº 5):
  - `email_nivel1_sem_nome_telefone_email`;
  - `email_nivel2e3_com_link_para_portal_sem_dado_no_url`;
  - `falha_de_email_reprocessada_pelo_outbox`.
- [ ] FALHA → implementar → PASSA → registrar.

---

## Fase 4 — WhatsApp (Z-API)

> Gerar `plans/plan-006-fase-4-whatsapp.md`.

### Tarefa 4.1: Porta de mensageria e adaptador Z-API

**Entrega:**
- porta `Mensageria` com `enviar(conversaId, texto|midia)`;
- recepção por webhook validado (autenticidade conforme o que a Z-API oferece);
- deduplicação por id da mensagem;
- um número;
- adaptador de teste em memória.

**Interfaces, produz:** `Mensageria.enviar`, que emite `MensagemRecebida{telefone, conteudo, idExterno, recebidaEm}`.

- [ ] Testes:
  - `webhook_nao_autenticado_rejeitado`;
  - `mensagem_repetida_processada_uma_vez`;
  - `envio_falho_reprocessado_pelo_outbox`;
  - `nao_existe_operacao_de_envio_em_massa` (a porta não aceita lista de destinatários).
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 4.2: Conversas e identificação

**Entrega:**
- `Conversa` ligada a um contato identificado pelo telefone: afiliado conhecido, lead existente (de qualquer jornada, mostrando todos os registros sem fundir) ou desconhecido;
- mensagens na linha do tempo do lead.

**Interfaces, produz:** `Conversas.identificar(telefone) -> {afiliado?, leads[], desconhecido}`.

- [ ] Testes:
  - `telefone_de_afiliado_identificado`;
  - `telefone_em_duas_jornadas_mostra_ambos_sem_fundir`;
  - `desconhecido_cria_conversa_sem_lead`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 4.3: Bot — menu e triagem

**Entrega:**
- menu com afiliado, empresa, comprador, dúvida e falar com alguém;
- a escolha abre ou continua o atendimento na fila certa (filas separadas para afiliados e empresas);
- fora do horário, avisa o horário de retorno (texto `[PENDENTE]`) e enfileira;
- toda mensagem do bot marcada como `BOT`.

**Interfaces, produz:** `Bot.processar(conversa, mensagem) -> AcaoBot` (`RESPONDER` | `TRIAR` | `PASSAR_HUMANO`).

- [ ] Testes:
  - `opcao_empresa_vai_para_fila_empresas`;
  - `opcao_humano_passa_imediatamente`;
  - `fora_do_horario_enfileira_e_avisa`;
  - `mensagens_do_bot_marcadas`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 4.4: Base de conhecimento e respostas com IA

**Entrega:**
- base de perguntas e respostas editável no CRM, com aprovação do gestor;
- upload de documentos de apoio;
- a IA responde **só** com conteúdo da base e dos documentos e cita a fonte internamente;
- assuntos de preço, comissão, contrato, reclamação ou sem resposta → `PASSAR_HUMANO`;
- registro das perguntas sem resposta;
- porta `ModeloIA` com adaptador de teste determinístico.

**Interfaces, produz:** `Conhecimento.buscar(pergunta) -> Trecho[]`, `Bot.responderComIA(pergunta) -> RESPOSTA{texto, fontes[]} | SEM_BASE`.

- [ ] Testes (Foco de revisão nº 4):
  - `pergunta_de_comissao_fora_da_base_passa_humano_sem_numero`;
  - `resposta_sempre_tem_fonte`;
  - `assunto_preco_sempre_passa_humano`;
  - `sem_base_registra_pergunta_sem_resposta`;
  - `documento_nao_aprovado_nao_e_usado`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 4.5: Inbox estilo WhatsApp Web

**Entrega:**
- lista de conversas | conversa | ficha do CRM ao lado;
- filtros: jornada, conta, fila, atendente, etapa, não lidas, aguardando resposta, prazo estourado;
- atribuir/transferir com contexto;
- mensagens novas aparecendo sem recarregar (o mecanismo vem do ADR).

- [ ] Testes:
  - `painel_equipe_inclui_volume_e_tempo_de_resposta_whatsapp`;
  - `transferir_preserva_historico_e_notifica`;
  - `atendente_so_ve_conversas_das_suas_filas`;
  - `filtro_prazo_estourado_correto`.
- [ ] FALHA → implementar → PASSA.
- [ ] Validação no BrowserOS neo: uma mensagem simulada → o bot faz a triagem → chega ao atendente da fila com a ficha ao lado.
- [ ] Rodar o `guardiao-da-marca`. Registrar.

### Tarefa 4.6: Aviso ao parceiro por WhatsApp

**Entrega:** canal `WHATSAPP` em `Notificacoes`, só com modelos aprovados e conteúdo cortado conforme o nível.

- [ ] Testes (Foco de revisão nº 5):
  - `whatsapp_nivel1_sem_dado_pessoal`;
  - `parceiro_sem_telefone_cadastrado_nao_quebra_fluxo`.
- [ ] FALHA → implementar → PASSA → registrar.

---

## Fase 5 — Landings e ECOA

> Gerar `plans/plan-007-fase-5-landings.md` (numerar conforme a sequência real do produto).

### Tarefa 5.1: Mini CMS com versões

**Entrega:**
- conteúdo da `Landing` em blocos predefinidos: título, texto, imagens, benefícios, perguntas, formulário (campos escolhidos) e CTA;
- `configMedicao` (IDs do GTM/GA4 e do Meta Pixel);
- rascunho → prévia privada → publicar → reverter, com histórico de versões e controle de edição concorrente;
- mídia com tipo e tamanho validados, sem SVG/HTML livres.

**Interfaces, produz:** `CMS.salvarRascunho`, `CMS.publicar(landingId) -> versao`, `CMS.reverter(landingId, versao)`, `CMS.versaoPublicada(host)`.

- [ ] Testes:
  - `publicar_cria_versao_imutavel`;
  - `reverter_restaura_versao_anterior_exata`;
  - `edicao_concorrente_gera_conflito`;
  - `upload_svg_rejeitado`;
  - `previa_privada_nao_e_publica`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 5.2: Publicador de landings

**Entrega:**
- app separado que resolve o host (`<sub>.mosaicovende.com.br`) → versão publicada;
- renderiza com Work Sans e o banner de consentimento (medição só após o aceite, como no site);
- injeta o GTM/Pixel da landing;
- envia o formulário ao `ReceberLead` com a chave, as UTMs e os IDs de clique;
- host desconhecido → 404;
- `noindex` em homologação.

O registro curinga na Cloudflare é ação externa e precisa de autorização.

- [ ] Testes:
  - `host_desconhecido_404`;
  - `sem_consentimento_nenhuma_requisicao_de_medicao`;
  - `formulario_envia_chave_e_utms_da_url`;
  - `landing_despublicada_some`.
- [ ] Validação no BrowserOS neo com dois hosts locais de teste.
- [ ] Rodar o `guardiao-da-marca` e o `revisor-seguranca`. Registrar.

### Tarefa 5.3: Acessos das landings

**Entrega:** contagem agregada de acessos por landing e dia, sem dado pessoal, exibida no CRM e no portal (T3.4). A fonte exata vem do plano da fase: contador próprio agregado ou API de analytics.

- [ ] Testes:
  - `acesso_contado_sem_identificador_pessoal`;
  - `portal_ve_so_acessos_das_suas_landings`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 5.4: Entrada do ECOA

**Entrega:**
- adaptador de entrada autenticado por credencial de integração, que transforma o envio do ECOA em `ReceberLead` com `jornada COMPRADOR_PARCEIRO` e a conta Rádio 88;
- o formato técnico é `[PENDENTE]`: o adaptador fica atrás de um mapeador substituível.

- [ ] Testes:
  - `ecoa_sem_credencial_rejeitado`;
  - `ecoa_vira_comprador_da_radio88`;
  - `ecoa_repetido_idempotente`.
- [ ] FALHA → implementar → PASSA → registrar.

---

## Fase 6 — Marketing e Meta

> Gerar o plano da fase.

### Tarefa 6.1: Conexões e vínculos

**Entrega:**
- várias conexões de conta de anúncios e de páginas/perfis: Mosaico e, por parceiro, conta própria ou orgânico conectado;
- vínculo de campanha Meta ↔ `Campanha` do catálogo;
- lista "sem campanha no catálogo" para o gestor resolver.

**Interfaces, produz:** porta `FonteMeta` com adaptador de teste, e `Vinculos.vincular(campanhaMetaId, campanhaId)`.

- [ ] Testes:
  - `gasto_nao_vinculado_aparece_sem_campanha_e_nunca_atribuido`;
  - `conta_de_parceiro_so_alimenta_aquele_parceiro`;
  - `token_de_conexao_nunca_exposto_ao_cliente`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 6.2: Sincronização periódica

**Entrega:** o executor importa gasto, impressões, cliques, leads e custo por lead (anúncios) e seguidores, alcance e engajamento (orgânico), com a data da última sincronização. A reimportação é idempotente por dia e campanha.

- [ ] Testes:
  - `reimportar_mesmo_dia_nao_duplica`;
  - `falha_da_fonte_mantem_ultimo_dado_e_marca_atraso`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 6.3: Lead Ads

**Entrega:** leads dos formulários nativos entram via `ReceberLead`, mapeados por formulário Meta → `ChaveFormulario`, com a atribuição da campanha.

- [ ] Testes:
  - `formulario_sem_chave_mapeada_vai_para_reserva_com_alerta`;
  - `lead_ads_repetido_idempotente`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 6.4: Custo até a venda e painel de marketing

**Entrega:**
- custo por lead e por venda e retorno por campanha (gasto do Meta ÷ leads/vendas registrados no CRM);
- painel de marketing;
- no portal, o gasto e o custo das campanhas daquele parceiro.

- [ ] Testes com dados fixos:
  - `custo_por_venda_usa_so_vendas_registradas`;
  - `sem_venda_mostra_traco_nao_zero`;
  - `toda_metrica_mostra_fonte_periodo_e_sincronizacao`.
- [ ] FALHA → implementar → PASSA → validar → registrar.

---

## Fase 7 — Vendas e comissões

> Gerar o plano da fase. O contrato com o Sistema Comercial precisa estar definido antes da T7.4.

### Tarefa 7.1: Venda unificada

**Entrega:**
- entidade `Venda` com origem `PORTAL` | `GESTOR` | `CONTRATO_SERVICO` | `SISTEMA_COMERCIAL`, valor, conta, oferta, afiliado opcional e lead de origem (para a atribuição);
- cancelamento auditado.

**Interfaces, produz:** `Vendas.registrar(origem, dados, ator)`, que emite `VendaRegistrada`, e `Vendas.cancelar(vendaId, motivo, ator)`.

- [ ] Testes:
  - `venda_sem_autoridade_rejeitada`;
  - `venda_ligada_ao_lead_herda_atribuicao`;
  - `cancelamento_exige_motivo_e_sai_dos_totais`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 7.2: Propostas e contratos de serviços Mosaico

**Entrega:**
- no `LeadEmpresa`: negócio → proposta (itens, valor, validade; modelos e preços `[PENDENTE]`, sem padrão) → contrato fechado;
- o contrato fechado gera a `Venda` `CONTRATO_SERVICO` em "Serviços Mosaico".

- [ ] Testes:
  - `proposta_enviada_nao_e_venda`;
  - `contrato_fechado_gera_uma_venda`;
  - `nenhum_preco_pre_preenchido`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 7.3: Regras de comissão

**Entrega:**
- `RegraComissao` versionada por conta/oferta e papel (afiliado, Mosaico);
- cálculo a cada `VendaRegistrada`, guardando a versão usada;
- valores reais `[PENDENTE]`: nenhuma regra ativa vem do seed.

- [ ] Testes:
  - `comissao_usa_regra_vigente_na_data_da_venda`;
  - `mudar_regra_nao_recalcula_passado`;
  - `venda_sem_regra_fica_pendente_de_regra`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 7.4: Integração com o Sistema Comercial

**Entrega:**
- entrada assinada de eventos de proposta e contrato fechado por afiliado, que vira `Venda` `SISTEMA_COMERCIAL` ligada ao afiliado;
- liberação automática de afiliado (troca o adaptador manual da T2.4).

Não altera o Sistema Comercial sem plano próprio no projeto dele e sem autorização.

- [ ] Testes:
  - `evento_sem_assinatura_rejeitado`;
  - `evento_repetido_idempotente`;
  - `afiliado_desconhecido_vai_para_conciliacao`;
  - `liberacao_automatica_registra_resultado_e_falha_volta_para_manual`.
- [ ] FALHA → implementar → PASSA → registrar.

### Tarefa 7.5: Painel de dinheiro

**Entrega:** vendas, valores e comissões por conta, afiliado, "Serviços Mosaico" e período. Fecha o painel do CEO (funil, equipe, dinheiro, marketing, afiliados).

- [ ] Testes:
  - `servicos_mosaico_separado_de_parceiros`;
  - `comissao_pendente_de_regra_destacada`.
- [ ] FALHA → implementar → PASSA.
- [ ] Validação final no BrowserOS neo e revisão de branch. Registrar.

---

## Depois (fora deste plano)

- importação de bases antigas;
- lead de parceiro → afiliado;
- API de Conversões do Meta;
- agenda;
- modo escuro;
- usuários individuais no portal;
- publicação em produção de cada fase, com o aceite LGPD.
