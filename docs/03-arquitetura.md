# 03 — Arquitetura

Forma do sistema, módulos, camadas, portas, outbox, estrutura do monorepo e os três fluxos principais. Fontes: [spec §4–§5](spec.md), [ADR-001 §2](adr-001-stack.md) e o plano mestre (T0.2 e T0.3). Estado em 04/12/2026: a Fase 0 e a Fase 1 estão implementadas no branch `fase-1-captura-fila` (seção "Estado da Fase 1" abaixo); o que é das fases 2 em diante continua **planejado**.

## Decisão de base (DEFINIDO)

**Monólito modular com Arquitetura Limpa:**

- uma API com módulos isolados por contexto de negócio;
- um schema por módulo no mesmo PostgreSQL, mais auditoria e outbox;
- eventos internos entre módulos pelo outbox;
- um executor de tarefas em segundo plano (worker);
- três frentes: CRM interno, Portal do cliente e Publicador de landings.

Por que não serviços separados ou um inbox pronto (Chatwoot): multiplicam deploy e custo e quebram o banco único (spec §4).

## Visão de execução

```text
Equipe Mosaico ──► crm.mosaicovende.com.br ─────┐  (Cloudflare Pages)
Parceiro ────────► portal.mosaicovende.com.br ──┤  HTTPS + Authorization: Bearer <token Clerk>
Site Mosaico, landings ──► porta pública de leads ┤
Z-API, Meta, Clerk, ECOA, Sistema Comercial ─► webhooks assinados
                                                 ▼
                         Cloudflare (TLS, WAF, limites) ─► Tunnel ─► VPS Hostinger (Docker)
                                                                     ├─ api     (Express, módulos)
                                                                     └─ worker  (filas + outbox, mesmos módulos)
                                                                            │
                                                     PostgreSQL (Neon) · um schema por módulo + auditoria + outbox

Visitante ─► <parceiro>.mosaicovende.com.br ─► Cloudflare Worker (landing-edge) ─► R2 (HTML publicado)
```

O hostname da API é `[PENDENTE: definido no plano da Fase 0]`.

## Módulos (contextos delimitados)

Pastas sem acento, em `apps/api/src/modules/<modulo>/` (ADR §2).

| Módulo (pasta) | Responsabilidade | Dono dos dados | Fase |
| --- | --- | --- | --- |
| `acesso` | Usuários internos e perfis; contas do portal; liberação e bloqueio; auditoria de acesso | usuários, perfis, contas de portal, permissões | 0 |
| `captacao` | Receber leads de qualquer origem, validar, deduplicar na jornada, registrar atribuição e criar o lead na jornada certa | recibos de entrada, origens, atribuição | 1 |
| `atendimento` | Filas, distribuição (rodízio e carteira), funil, tarefas, histórico, prazos e alertas; inbox WhatsApp; bot | leads de atendimento, etapas, tarefas, conversas, mensagens | 1, 4 |
| `afiliados` | Ficha, avaliação, decisão, direcionamento, liberação no Sistema Comercial | afiliados, avaliações, direcionamentos | 2 |
| `parceiros` | Parceiros, níveis de acesso do portal, o que cada um vê, venda marcada no portal | parceiros, configuração de portal | 3 |
| `catalogo` | Conta → oferta → campanha → nicho → landing; chave de formulário; UTMs; mini CMS; versões publicadas; medição por landing | catálogo, conteúdo, versões | 1, 5 |
| `marketing` | Conexões Meta, gasto, resultados, orgânico, Lead Ads, acessos das landings | métricas importadas, conexões | 6 |
| `vendas` | Vendas (portal, gestor, contrato de serviço, Sistema Comercial), regras de comissão versionadas, comissões | vendas, regras, comissões | 3, 7 |
| `notificacoes` | Avisos no CRM, no portal, por e-mail e WhatsApp, com modelos aprovados e versionados | modelos, envios | 1, 3, 4 |
| `painel` | Leitura consolidada para CEO, gestores e portal, sem regra de negócio própria | visões de leitura | 1 em diante |

**Regras entre módulos (RECOMENDADO no spec, obrigatórias neste produto):**

- um módulo acessa dados de outro só pela interface pública dele (caso de uso ou consulta) ou por evento;
- nunca por consulta direta às tabelas alheias;
- o `painel` é a exceção controlada: lê visões preparadas para leitura.

## Estado da Fase 1 (implementado em 03 e 04/12/2026, no branch `fase-1-captura-fila`)

| Módulo | Schema | O que existe | Fala com |
| --- | --- | --- | --- |
| `acesso` | `acesso` | Usuários, perfis, convite, desativação, carteira do gestor de parceiro (`PATCH /usuarios/:id/contas`) | — |
| `catalogo` | `catalogo` | Conta, oferta, campanha, nicho, landing (cadastro, ainda não publicada) e chave de formulário com ativação; seed com 6 chaves de EMPRESA e 1 de AFILIADO | `atendimento` (porta `VerificadorDeFila`) |
| `atendimento` | `atendimento` | Filas, carteira, disponibilidade e horários; funis e etapas; lead com tabelas por jornada; distribuição por rodízio, reserva e prazos em horário útil; tarefas com próxima ação obrigatória; linha do tempo; fila de leads; verificador de prazos periódico (pg-boss) | `catalogo` (nomes, chaves, contas, campanhas, pelas portas), `acesso` (diretório de usuários) |
| `captacao` | `captacao` | Porta pública `POST /api/publico/v1/leads`: recibo, idempotência, atribuição, limite por IP e por chave | `catalogo` (`ResolverChave`) e `atendimento` (`EntradaDeLeads`), na mesma unidade de trabalho |
| `notificacoes` | `notificacoes` | Avisos do canal `CRM` e tempo real: o worker grava o aviso e faz `NOTIFY crm_tempo_real`; a API faz `LISTEN` e entrega pelo WebSocket `/api/crm/v1/tempo-real` | `atendimento` (leitura `AlcanceDeLeads`, para filtrar pela visibilidade do lead) |
| `painel` | `painel` (só visões) | `GET /painel/funil` e `/painel/equipe` | só as visões SQL `painel.funil` e `painel.equipe` |

**R6 — o painel só lê as próprias visões SQL (DEFINIDO no ledger do plan-003, 03/12/2026):** a leitura entre schemas é permitida **somente** em visões e funções do schema `painel`, criadas por migration e fora do `schema.prisma`. O código do módulo `painel` não cita tabela de outro schema (teste `codigo_do_painel_nao_cita_tabelas_de_outros_schemas`) nem importa casos de uso de outro módulo (regra `painel-nao-importa-casos-de-uso-de-outros-modulos` do teste de arquitetura; a única exceção é o `index.ts` do `acesso`, para o tipo do usuário). Mudar uma coluna das tabelas usadas por uma visão exige `DROP VIEW` e recriar na mesma migration. As definições dos KPIs estão em [13](13-painel-e-kpis.md).

**Tempo real (R4):** o worker e a API são processos diferentes, então o aviso viaja por `NOTIFY`/`LISTEN` do PostgreSQL, com a carga só de `{usuarioId, tipo, id}`. O `NOTIFY` não é durável: o cliente refaz as consultas ao receber `ressincronizar`. Contrato em [09](09-contratos-api-e-seguranca.md).

## Estado da Fase 2 (implementado em 06 e 07/12/2026, no branch `fase-2-afiliados`)

Plano 005. Implementado e validado no Docker local; nada publicado. Detalhes e o que não foi validado em [relatorios/fase-2.md](relatorios/fase-2.md).

| Módulo | Schema | O que existe | Fala com |
| --- | --- | --- | --- |
| `afiliados` | `afiliados` | Avaliação por lead, com estado próprio (`EM_AVALIACAO`, `COMPLEMENTO_PEDIDO`, `APROVADO_AGUARDANDO_LIBERACAO`, `RECUSADO`, `LIBERADO`) e histórico de transições; critérios e marcações (`ATENDE`, `NAO_ATENDE`, `NAO_SE_APLICA`); regra da nota versionada e nota decomposta, gravada com a versão; entrevistas; decisões (aprovar com frentes, recusar com motivo, pedir complemento) e reabertura; direcionamento às contas de parceiro; liberação manual confirmada pelo CEO | `atendimento` (por `LeitorDeAfiliado` e `SituacoesDeAvaliacao`), `catalogo` (por `ContasDeParceiro`), `acesso` (por `AutorizacaoAfiliados`), `notificacoes` (evento `AfiliadoAprovado`), `painel` (visão `painel.afiliados`) |
| `atendimento` | `atendimento` | Expõe `LeitorDeLeads` (leitura do lead com a mesma visibilidade da ficha) e a porta `SituacoesDeAvaliacao`, usada por Contatos | — (o `afiliados` implementa a situação; o atendimento não lê tabela dele) |
| `catalogo` | `catalogo` | Expõe `ContasParceiroAtivas` (contas de tipo `PARCEIRO`, com `codigoFrente`) | — |
| `notificacoes` | `notificacoes` | Aviso `AFILIADO_APROVADO` no canal `CRM`, para CEO e gestores de afiliados do lead (`AvisosDeEventos.afiliadoAprovado`) | `atendimento` (`AlcanceDosLeads.gestoresDoLead`) |
| `painel` | `painel` (só visões) | `GET /painel/afiliados`, lendo só `painel.afiliados` | só a visão |

**Tabelas do schema `afiliados`:** `Avaliacao` (uma por lead, índice único em `leadId`), `TransicaoAvaliacao`, `Criterio`, `MarcacaoCriterio`, `RegraNota` (índice parcial único `regra_nota_uma_ativa`, mantido por SQL manual na migration), `NotaAvaliacao` (com `sequencia` para a ordem das notas), `Entrevista`, `Decisao`, `Direcionamento` e `Liberacao` (índice único em `avaliacaoId`). Nenhuma coluna de CPF.

**Portas e adaptadores do módulo:**

| Porta | Adaptador | Para quê |
| --- | --- | --- |
| `LeitorDeAfiliado` | `LeitorDeAfiliadoPorAtendimento` (sobre `LeitorDeLeads`) | Lê o lead, o alcance e só os campos fechados da nota; nenhum dado pessoal |
| `ContasDeParceiro` | `ContasParceiroPorCatalogo` (sobre `ContasParceiroAtivas`) | Confirma que a frente escolhida é conta de parceiro |
| `AutorizacaoAfiliados` | `AutorizacaoAfiliadosPorAcesso` | Confere `afiliados.avaliar` e `afiliados.liberar` pelo `acesso`, falhando fechado |
| `RepositorioAfiliados` | `RepositorioAfiliadosPrisma` (e versão em memória para teste) | Persistência, com `travarAvaliacaoPorLead` (`SELECT … FOR UPDATE`) |
| `SistemaComercial` | `SistemaComercialManual` | Liberação. O adaptador manual só devolve `{ registrado: true }` e não abre rede. A integração é a T7.4 |
| `SituacoesDeAvaliacao` (porta do `atendimento`) | `SituacoesDeAvaliacaoPrisma` (no `afiliados`) | Situação da avaliação em Contatos, sem o `atendimento` ler tabela do `afiliados` |

**Eventos:** `AfiliadoAprovado { avaliacaoId, leadId, contaIds }` vai pelo outbox na **mesma transação** da decisão APROVAR, e só com ids. A liberação grava o `Liberacao` e a auditoria `AFILIADO_LIBERADO` na mesma transação; a unicidade por avaliação barra a segunda confirmação.

**Regras de transação:** decisão, entrevista, reabertura, liberação e marcação travam a linha da avaliação (`FOR UPDATE`) e conferem o estado dentro da transação. Duas decisões concorrentes geram uma só transição; a outra responde `CONFLITO`. A porta `SistemaComercial` é chamada **dentro** da transação de liberação: isso é aceitável com o adaptador manual, e é condição para a T7.4 (ver [pendencias](pendencias.md) §13).

**Painel:** `GET /painel/afiliados` lê a visão `painel.afiliados`, com as colunas `lead_id`, `recebido_em`, `estado_avaliacao`, `primeira_decisao_em` e `morno`. Nenhuma coluna pessoal; a seção nunca soma com outras jornadas (definições em [13](13-painel-e-kpis.md)).

**Teste de arquitetura:** `modulo_afiliados_respeita_dependencias` cobre o módulo novo. `situacao_vem_pela_porta_e_nao_pelo_schema` garante que a situação chega ao `atendimento` pela porta, e não por consulta às tabelas do `afiliados`.

## Estado da Fase 3 (implementado em 07/12/2026, no branch `fase-3-portal`)

Plano 006. Implementado e testado no Docker local; nada publicado. Detalhes e o que não foi validado em [relatorios/fase-3.md](relatorios/fase-3.md).

| Módulo | Schema | O que existe | Fala com |
| --- | --- | --- | --- |
| `acesso` | `acesso` | Contas de portal (`CONVIDADA`, `ATIVA`, `BLOQUEADA`); convite, liberação e bloqueio, só pelo CEO (`portal.gerenciar`); autenticação do portal pelo token do Clerk, com a sessão montada no banco do CRM. O bloqueio revoga as sessões da conta no Clerk | `notificacoes` (convite pela outbox), Clerk (verificação do token) |
| `parceiros` | — (sem tabela própria) | Política do portal (`PoliticaPortal`: filtrar e permitir); leituras por nível (resumo, funil, landings, leads, vendas); ações do parceiro (mover etapa e registrar venda); avisos do portal | `catalogo` (`ReferenciasDaConta`, por `landings-por-catalogo`), `atendimento` (`LeadsDaConta`, por `leads-por-atendimento`), `painel` (`NumerosDaConta`, por `numeros-por-painel`), `vendas` (registro da venda) |
| `vendas` | `vendas` | Venda com origem `PORTAL` ou `GESTOR`; uma venda ativa por lead (índice único em `leadAtivoId`); cancelamento quando o lead sai de Ganho; visão `painel.vendas_conta` | `atendimento` (porta `VendasDoLead`, **obrigatória**) |
| `atendimento` | `atendimento` | Entrega ao parceiro (`entregue_em`, `entregue_por_id`, evento `LeadEntregue`); correção de etapa pelo gestor, com motivo; movimento pelo parceiro, só em lead `COMPRADOR_PARCEIRO` entregue a ele | `vendas` (porta), `catalogo` (nomes, pelas portas) |
| `notificacoes` | `notificacoes` | Canais `PORTAL` e `EMAIL` (enum aditivo); modelos versionados em `modelo_mensagem` (índice único com `NULLS NOT DISTINCT`, para o nível nulo); envio com estados `PENDENTE`, `ENVIADO` e `RECUSADO` (final, sem reenvio); adaptador Resend escrito e desligado; falso como padrão | `atendimento` (`AlcanceDosLeads`), `parceiros` (aviso cortado pelo nível) |
| `painel` | `painel` (só visões) | `painel.landings_conta` (ids, nome da landing e subdomínio, sem dado pessoal) e `painel.vendas_conta`; ambas usadas pelo portal, sempre filtradas pela conta | só as visões |

**Regras de transação:**
- Entrega e movimento pelo parceiro travam a linha do lead e conferem o estado dentro da transação. Dois registros de venda ao mesmo tempo geram uma venda só; a segunda chamada responde `LEAD_JA_NA_ETAPA`.
- Conflito do índice único de venda vira `CONFLITO` sem nova consulta na mesma transação. Regra fixada por comentário no caso de uso e por teste de integração com PostgreSQL.
- Correção do gestor para Ganho **não cria venda** nesta fase (origem `GESTOR` fica para a Fase 7).

**Regra de dado pessoal:** o portal nunca recebe lead que não esteja entregue à conta. O aviso de lead novo sai sem nome, telefone ou e-mail, e o `leadId` só vai ao nível que pode ver o lead.

**Painel do portal:** `GET /api/portal/v1/resumo` e `/funil` leem `painel.funil`, `painel.vendas_conta` e `painel.landings_conta`. Definições em [13](13-painel-e-kpis.md).

**Aplicação e rotas:** o portal responde em `/api/portal/v1` (ver [09](09-contratos-api-e-seguranca.md), seção Portal do parceiro). O app `apps/portal` roda na porta 5281 (Vite, `strictPort`) e é um app separado do CRM, com login pelo Clerk do portal.

## Camadas de cada módulo

```text
modules/<modulo>/
├── dominio/        entidades, objetos de valor, regras e eventos de domínio
├── casos-de-uso/   orquestração das regras; define as portas (interfaces) que precisa
├── adaptadores/    implementações das portas: Prisma, Clerk, Z-API, Resend, Meta, R2… e as versões em memória para teste
└── entrada/        rotas e controllers HTTP, webhooks, manipuladores de fila: traduzem para comandos dos casos de uso
```

**Regra de dependência (as setas apontam para dentro):**

```text
entrada ──► casos-de-uso ──► dominio ──► kernel
adaptadores ──► (implementam portas de) casos-de-uso / dominio
```

- `dominio` não conhece banco, HTTP, Clerk, Z-API, Meta nem e-mail. Importa só o próprio domínio e o kernel.
- `casos-de-uso` dependem do domínio e de **portas**; nunca importam `adaptadores`.
- `adaptadores` e `entrada` são a borda: podem importar bibliotecas externas.
- Um módulo nunca importa as camadas internas de outro módulo.
- **Teste de arquitetura `arquitetura.respeita-dependencias` (T0.2):** falha se (a) `dominio` importa algo fora do próprio domínio ou do kernel; (b) `casos-de-uso` importa `adaptadores`; (c) um módulo importa as camadas internas de outro. Ele roda no comando de teste padrão e precisa falhar primeiro contra uma violação proposital.
- RECOMENDADO: as portas ficam em `casos-de-uso/` do módulo que as usa; portas compartilhadas (como `Relogio`) ficam no kernel.

## Kernel compartilhado (T0.3)

Local exato: `[PENDENTE: definido na T0.2]`. Conteúdo planejado:

| Peça | Interface planejada |
| --- | --- |
| IDs opacos | UUID, nunca sequencial em nada exposto |
| `Relogio` | `Relogio.agora()`, injetável (testes com relógio fixo) |
| `Resultado<Ok, Erro>` | Retorno dos casos de uso, com códigos de erro estáveis ([04](04-padroes-de-codigo.md)) |
| `EventoDeDominio` | Base dos eventos |
| `UnidadeDeTrabalho` | `UnidadeDeTrabalho.executar(fn) -> Resultado`: uma transação |
| Outbox | `Outbox.registrar(evento)`, só dentro de uma unidade de trabalho |
| Executor | `Executor.processarPendentes()`, rodado pelo worker |

## Portas e adaptadores

Nomes vindos do spec, do ADR ou do plano mestre. Os marcados com (R) são RECOMENDADOS e o nome final sai do plano da fase.

| Porta | Módulo | Para quê | Adaptador real | Adaptador de teste | Fase |
| --- | --- | --- | --- | --- | --- |
| `Relogio` | kernel | Instante atual | Relógio do sistema | Relógio fixo | 0 |
| `UnidadeDeTrabalho` / `Outbox` | kernel | Transação e eventos | Prisma + tabela de outbox | Em memória | 0 |
| Fila de tarefas | kernel | Tarefas em segundo plano | Fila sobre o PostgreSQL (ex.: pg-boss); Redis/Upstash depois | Em memória | 0 |
| `Identidade` (R) | acesso | Verificar o token e obter o id externo do usuário | Clerk | Identidade de teste | 0 |
| `AntiRobo` (R) | captacao | Verificar o desafio anti-robô | Turnstile | Adaptador de teste **identificado** | 1 |
| `SistemaComercial` | afiliados, vendas | Liberar afiliado; receber vendas | Manual (Fase 2, só registra); integração (Fase 7) | Em memória | 2, 7 |
| `Email` (R) | notificacoes | Enviar e-mail com modelo aprovado | Resend | Caixa de saída em memória | 3 |
| `Mensageria` | atendimento | `enviar(conversaId, texto\|midia)`; recepção por webhook. **Não aceita lista de destinatários** | Z-API | Em memória | 4 |
| `ModeloIA` | atendimento | Responder só com trechos da base aprovada | `[PENDENTE: Fase 4]` | Determinístico | 4 |
| `Armazenamento` (R) | catalogo, atendimento | Documentos do bot, mídia e HTML das landings, com URL assinada | Cloudflare R2 | Em memória | 4, 5 |
| `FonteMeta` | marketing | Gasto, resultados, orgânico, Lead Ads | Meta | Em memória | 6 |

**Nome "Fila":** o domínio tem a entidade `Fila` (fila de atendimento, módulo `atendimento`). A porta técnica de tarefas em segundo plano se chama `FilaDeTarefas` (decidido em 02/12/2026, ver ADR-001).

Sem credenciais, os adaptadores locais de teste ficam **claramente identificados**. Em modo operacional, falta de credencial é falha segura, nunca mock silencioso.

## Outbox e eventos

- Toda gravação que gera efeito fora do módulo registra o evento **na mesma transação** (`Outbox.registrar` dentro da `UnidadeDeTrabalho`).
- O worker processa os pendentes: um manipulador roda **uma vez** mesmo com executores concorrentes; falhas têm tentativas espaçadas (backoff) e depois estado `FALHOU`, inspecionável.
- **Nenhuma chamada externa dentro da transação** (e-mail, WhatsApp, upload, build da landing) e nada de "dispara e esquece" depois da resposta HTTP.
- Eventos do domínio (plano mestre): `LeadRecebido`, `LeadAtribuido`, `PrazoEstourado`, `LeadEntregue`, `EtapaAlterada`, `VendaRegistrada`, `AfiliadoAprovado`, `MensagemRecebida`.

## Estrutura do monorepo (ADR §2, RECOMENDADO)

```text
CRM-Operacao-Mosaico/
├── AGENTS.md · CLAUDE.md · progress.md
├── .claude/agents/          # subagentes nativos do Claude Code
├── agents/                  # referências detalhadas dos papéis
├── docs/                    # spec, ADR, guidelines (este índice em docs/README.md)
├── plans/                   # plan-001-plano-mestre.md e os plan-NNN de cada fase
├── apps/                    # (planejado)
│   ├── api/                 # Express. src/modules/<modulo>/{dominio,casos-de-uso,adaptadores,entrada}
│   ├── worker/              # executor de filas e do outbox; mesma base de código dos módulos, só registra manipuladores
│   ├── crm/                 # Vite + React (equipe interna)
│   ├── portal/              # Vite + React (parceiros); implementado na Fase 3, porta 5281
│   └── landing-edge/        # Cloudflare Worker: host → HTML no R2
└── packages/                # (planejado)
    ├── database/            # schema Prisma, migrations, cliente server-side
    ├── contracts/           # schemas Zod e tipos de entrada/saída (sem segredos)
    ├── ui/                  # tokens Mosaico, shadcn adaptado, Lucide, Geist
    ├── landing-renderer/    # React → HTML estático (usado ao publicar)
    └── config/              # tsconfig, eslint, vitest base
```

Como o worker compartilha os módulos com a API (pacote, caminho ou build) fica `[PENDENTE: definido na T0.2]`. Não crie pastas vazias nem pacotes sem consumidor.

## Fluxos principais

### 1. Envio de lead → fila (Fase 1)

```text
formulário (site, landing) ─► POST porta pública { chaveFormulario, idempotencia, dados, atribuicao, antiRobo }
  entrada: Zod, limite de corpo, limite por origem
  ReceberLead:
    Catalogo.resolverChave ─► jornada, conta, oferta, campanha?, nicho?, fila   (inválida/inativa → erro)
    idempotência (chave do cliente + hash do conteúdo): repetido → mesmo protocolo; conteúdo diferente → CONFLITO
    AntiRobo.verificar ─► reprovado → erro
    deduplicação na mesma jornada e conta ─► existe? vira histórico : lead novo
    aviso "possível mesmo contato" se o telefone existe em outra jornada (sem fundir)
    Distribuicao.atribuir ─► rodízio na carteira | FilaReserva com alerta se ninguém disponível
    UnidadeDeTrabalho: lead + atribuição + responsável + tarefa PROXIMA_ACAO (vencimento útil) + histórico
                       + Outbox(LeadRecebido, LeadAtribuido)
  commit ─► resposta { protocolo } (igual para contato novo ou existente)
worker ─► Notificacoes (CRM; depois portal, e-mail e WhatsApp conforme o nível do parceiro)
```

ECOA e Lead Ads entram por adaptadores próprios que chamam o mesmo `ReceberLead`.

### 2. Mensagem de WhatsApp → bot → atendente (Fase 4)

```text
Z-API ─► webhook (autenticidade validada, corpo bruto preservado)
  deduplicação pelo id da mensagem ─► grava + Outbox(MensagemRecebida) ─► 200 rápido
worker:
  Conversas.identificar(telefone) ─► afiliado conhecido | leads de qualquer jornada (todos, sem fundir) | desconhecido
  Bot.processar ─► RESPONDER (só com a base aprovada, com fonte, marcada BOT)
                 | TRIAR (abre ou continua o atendimento na fila certa)
                 | PASSAR_HUMANO (pedido, sem resposta, preço, comissão, contrato, reclamação)
  fora do horário: enfileira e avisa o horário de retorno (texto PENDENTE)
inbox (WebSocket) ─► atendente da fila vê a conversa com a ficha do CRM ao lado
resposta do atendente ─► Outbox ─► worker ─► Mensageria.enviar (uma conversa por vez; nunca em massa)
```

### 3. Publicação de landing (Fase 5)

```text
gestor edita rascunho no mini CMS ─► prévia privada ─► publicar
  CMS.publicar(landingId): UnidadeDeTrabalho grava a versão imutável + Outbox(evento de publicação)
worker (fora da transação):
  landing-renderer gera o HTML estático (React + Helmet, Work Sans, banner de consentimento, GTM/Pixel da landing só após o aceite)
  Armazenamento grava no R2
visitante ─► <parceiro>.mosaicovende.com.br ─► Worker resolve o host ─► HTML publicado | host desconhecido → 404
formulário da landing ─► porta pública (fluxo 1), com a chave, as UTMs e os IDs de clique
reverter ─► volta a servir a versão anterior exata
```

O registro curinga `*.mosaicovende.com.br` na Cloudflare é ação externa e precisa de autorização. O ponto exato em que o HTML é gerado (API depois do commit ou worker) sai do plano da Fase 5.

## Onde colocar cada coisa

| Preciso… | Vai em |
| --- | --- |
| Uma regra de negócio, entidade ou evento | `apps/api/src/modules/<modulo>/dominio/` |
| Um caso de uso e as portas que ele usa | `apps/api/src/modules/<modulo>/casos-de-uso/` |
| Um repositório Prisma ou um adaptador externo, e a versão em memória | `apps/api/src/modules/<modulo>/adaptadores/` |
| Uma rota HTTP, um webhook ou um manipulador de fila | `apps/api/src/modules/<modulo>/entrada/` (o worker só registra os manipuladores) |
| Uma visão de leitura para painel ou portal | `apps/api/src/modules/painel/` |
| Um schema de entrada/saída usado pelo front e pela API | `packages/contracts/` |
| Uma tabela, migration ou seed | `packages/database/` (seed só com `[PENDENTE]` e `EXEMPLO FICTÍCIO`) |
| Um token, componente base ou ícone | `packages/ui/` |
| Uma tela do CRM interno / do portal | `apps/crm/` / `apps/portal/` |
| Um bloco de landing | `packages/landing-renderer/` |
| Servir landing por host | `apps/landing-edge/` |
| Config de TypeScript, ESLint ou Vitest | `packages/config/` |
| Algo do kernel (IDs, `Relogio`, `Resultado`, outbox) | `[PENDENTE: definido na T0.2]` |
| Um ativo de marca | Copiar de `../../marca/` **sem alterar** para `packages/ui` (ou `public/` do app) |

## Fronteiras

- **Entre módulos:** só interface pública ou evento; o teste de arquitetura vigia.
- **Front × back:** os apps de frontend não importam `packages/database`, SDKs de servidor nem segredos. Importam só `packages/contracts` e `packages/ui`. Variáveis `VITE_*` são públicas.
- **CRM × portal:** dois apps; o portal não importa código do CRM interno. Uma conta de portal nunca acessa rotas do CRM.
- **Jornadas:** entidades separadas (`LeadAfiliado`, `LeadEmpresa`, `LeadComprador`, com base comum de atendimento). Nada funde registros de jornadas diferentes.
- **Site Mosaico:** fala com o CRM só pelo contrato público da porta de leads.
- **Sistema Comercial (`../../../Sistema-Propostas-kanban/`):** outro projeto. Nunca importar código dele nem conectar ao banco dele; integração só pela porta `SistemaComercial`, com contrato definido (Fase 7).
