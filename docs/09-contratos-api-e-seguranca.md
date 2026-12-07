# 09 — Contratos de API e segurança

Como a API se organiza, quem pode chamar o quê, como os erros e a idempotência funcionam, e as regras de dados pessoais e LGPD. Fontes: [spec §3, §6](spec.md), [ADR-001 §3](adr-001-stack.md), restrições globais do plano mestre e o padrão do `../../Site-Mosaico/docs/backend-planejado.md` §7–§8. Estado em 04/12/2026: a porta pública de leads, o WebSocket de tempo real e as rotas do CRM da Fase 1 estão **implementados e testados localmente** (não publicados); o portal do parceiro foi implementado na Fase 3 (07/12/2026, seção própria abaixo); os webhooks e as rotas internas continuam **planejados**. O formato do portal e o catálogo de erros completo saem dos planos das fases (spec §9).

## Grupos de rotas

Nomes de prefixo RECOMENDADOS; o nome final sai do plano da Fase 0 (`plan-002`) e da Fase 1.

| Grupo | Prefixo recomendado | Quem chama | Autenticação |
| --- | --- | --- | --- |
| **Porta pública de leads** | `/api/publico/v1/leads` (implementado, T1.4) | Site Mosaico, landings | Nenhuma sessão: chave de formulário + anti-robô (Turnstile; adaptador de teste só em dev/test) + limite por IP e por chave |
| **CRM interno** | `/api/crm/v1/...` | App `crm` | Bearer do Clerk + perfil interno ativo no CRM |
| **Portal do parceiro** | `/api/portal/v1/...` | App `portal` | Bearer do Clerk + conta de portal liberada no CRM |
| **Webhooks** | `/api/webhooks/<provedor>` | Z-API, Meta (Lead Ads), Clerk, Sistema Comercial, ECOA | Assinatura, segredo ou credencial de integração de cada provedor |
| **Internos** | `/api/interno/v1/...` | Worker e publicador, quando precisarem da API | Credencial interna; **nunca exposto ao público** (bloqueado na Cloudflare) |
| **Tempo real** | WebSocket `/api/crm/v1/tempo-real` (implementado, T1.8) | App `crm` (avisos; inbox na Fase 4) | Token do Clerk na **primeira mensagem** (nunca na URL), perfil ativo no CRM; renovação antes de expirar |
| Saúde | `GET /api/crm/v1/saude` (e `GET /api/saude`), implementado na Fase 0 | Healthcheck do container | Sem dados, sem autenticação, sem detalhes internos |

- **Versão no caminho** (`/v1`). Mudança incompatível cria `/v2`; o anterior convive até os clientes migrarem.
- **Contratos** em `packages/contracts` (Zod), compartilhados pelo front e pela API. O servidor sempre revalida.
- Nenhum endpoint público lista leads, busca contato ou revela se um contato existe.
- Documentação da API (OpenAPI gerado dos schemas Zod, como pedia o site): `[PENDENTE: decidir na T0.2]`.

**Rotas do CRM da Fase 1 (`/api/crm/v1`, todas com Bearer do Clerk, perfil ativo, `Cache-Control: no-store` nas de leitura de dados; contratos em `packages/contracts`):** `eu`, `usuarios` (lista, convite, perfil, contas, desativar), catálogo (contas, ofertas, campanhas, nichos, landings e `chaves/:id/ativar|desativar`), `atendimento` (filas, membros, horário e disponibilidade, funis e etapas, `leads`, `leads/:id`, `leads/:id/funil`, `leads/:id/etapa`, `leads/:id/notas`, `leads/:id/linha-do-tempo`, `tarefas/:id/concluir`, `tarefas/minhas-do-dia`, `rotulos-da-fila`, `contatos/busca` (POST, plano 004 Tarefa G; com `frente` e `incluirQueroIndicar`, plano 004 Tarefa H), `notificacoes/avisos`, `operacao/outbox/falhou`, `painel/funil`, `painel/equipe`, `painel/empresas` e `painel/empresas/:id` (plano 004 Tarefa H). A visibilidade é decidida no servidor: lead fora do alcance responde `NAO_ENCONTRADO`, sem revelar que existe; o atendente recebe 403 no painel. Nenhuma rota do CRM aceita dado pessoal na URL. A busca de contatos (`POST /atendimento/contatos/busca`, nome, e-mail ou telefone, 2 a 80 caracteres) vai no corpo: a rota não tem query, a resposta sai com `no-store`, e o texto buscado não entra no log (teste `busca_nao_aparece_no_log`). A jornada pedida precisa estar no escopo do perfil: gestor de afiliados só `AFILIADO`; gestor de parceiro só `COMPRADOR_PARCEIRO`; outra jornada responde 403.

**Empresas do portfólio (plano 004, Tarefa H).** `GET /api/crm/v1/painel/empresas` (lista) e `GET /api/crm/v1/painel/empresas/:id` (detalhe, `ResumoEmpresaDetalhe`), com `painel.ver` (ruling R4). Leem só a visão `painel.resumo_conta` (agregados e nomes de catálogo, sem nome, contato ou texto de lead; teste `visao_sem_dado_pessoal`). O escopo sai do servidor: CEO vê todas as empresas e as três jornadas; gestor de afiliados vê as empresas com a jornada `AFILIADO`; gestor de parceiro vê só as contas da carteira, com `COMPRADOR_PARCEIRO`, e empresa fora dela responde 404. `afiliadosInteressados` só vai para CEO e gestor de afiliados (D10). As pessoas de cada empresa vêm de `POST /atendimento/contatos/busca` com `contaId` ou `frente`, nunca de uma busca nova. A frente da conta (`codigoFrente`: radio, canella, avenos, free, bravite) é única, opcional e só de conta de parceiro: conflito responde `CONFLITO` com `detalhes.motivo = CODIGO_FRENTE_EM_USO`.

**Carteira do gestor de parceiro (implementado na Tarefa I da Fase 1, 04/12/2026):** `PATCH /api/crm/v1/usuarios/:id/contas` com `{ contas: uuid[] }` (até 200, corpo estrito). Só o CEO (`usuarios.gerenciar`); só para alvo `GESTOR_PARCEIRO` não inativo (senão `CONFLITO`); cada conta precisa existir no catálogo (senão `VALIDACAO`, campo `contas`). Auditoria `usuario.contas_alteradas` só com ids. O CORS do `/api/crm` passou a aceitar `PUT` e `DELETE` (as rotas de filas e de exclusão já usavam esses métodos).

## Porta pública de leads — contrato (implementado na T1.4, 03/12/2026)

Contrato Zod em `packages/contracts/src/captacao.ts` (`comandoReceberLead`, `dadosAfiliado`, `dadosEmpresa`, `dadosComprador`, `atribuicaoPublica`, `respostaReceberLead`). Consumidor: `../../Site-Mosaico/plans/plan-007-site-enviando-ao-crm.md`. Estado: **implementado e testado localmente; não validado com o site nem publicado**.

**`POST /api/publico/v1/leads`** — sem sessão, sem cookie. Cabeçalho `Content-Type: application/json`. Corpo de no máximo **16 kB**, estrito (campo extra → `VALIDACAO`).

| Campo | Tipo | Regra |
| --- | --- | --- |
| `chaveFormulario` | texto | Valor da `ChaveFormulario` (`cf_` + 32). Não é segredo: identifica a origem. Uma chave → uma oferta (D12: no `/para-empresas`, uma chave por serviço + "Ainda não sei") |
| `idempotencia` | UUID | Gerado pelo cliente na primeira tentativa; reenvio com o mesmo conteúdo reaproveita (plan-007 D9) |
| `dados` | objeto | Validado pelo esquema da **jornada da chave** (abaixo) |
| `atribuicao` | objeto, opcional | `origem?` (ex.: `site-renda-mosaico`), `utm?{source,medium,campaign,content,term}`, `fbclid?`, `gclid?`, `landingId?` (UUID). Textos de até 200 (`fbclid`/`gclid` 500) |
| `aceite` | `{versao}` | Obrigatório (D13). `PENDENTE` só em `development`/`test`; em `production` → `VALIDACAO` (`aceite.versao`) |
| `antiRobo` | `{token}` | D8. Em `development`/`test` o adaptador de teste aprova só o token **`teste-local-ok`** (`TOKEN_ANTIROBO_DE_TESTE`). Em produção a API **não sobe** com o adaptador de teste: entra o Turnstile antes de qualquer captação real |

`dados` por jornada:

- **AFILIADO** (espelho do `intakeSchema` do site, em Zod 4): `nome` (3–120, nome e sobrenome), `whatsapp` (10 ou 11 dígitos), `email`, `cidade`, `uf`, `vendas`, `segmentos[]` (≥ 1), `frente`, `pagamento`, `origem` (como conheceu; gravado como `comoConheceu`), `indicacao?`, `interesse?{produto, origem:"seu-produto", em (ISO 8601)}`. O `aceite: true` do site **não** vai em `dados`: vai como `aceite{versao}`. `interesse` é gravado separado da `frente`.
- **EMPRESA** (espelho do `contactSchema` do `/para-empresas`): `nome` (2–120), `empresa` (2–160), `contato` (e-mail **ou** telefone com DDD, 10–13 dígitos; o servidor detecta o formato e grava no campo certo; o zero de tronco do DDD, como em `(021) 99999-9999`, é descartado antes da conferência), `servico` (`diagnostico-de-vendas`, `geracao-de-leads`, `consultoria-comercial`, `operacao-de-vendas`, `palestras-comerciais`, `nao-sei`), `objetivo` (10–2000).
- **COMPRADOR_PARCEIRO** (provisório até a `Landing` ter campos configuráveis, Fase 5): `nome`, `telefone?`, `email?` (ao menos um), `respostas?` (até 20 pares `chave_curta → texto ≤ 500`).

**Respostas**

| Situação | Status | Corpo |
| --- | --- | --- |
| Aceito (lead novo **ou** reenvio que virou histórico) | `201` | `{ "protocolo": "XXXX-XXXX-XXXX" }`, igual nos dois casos. Protocolo aleatório (Base32 de Crockford, 60 bits), **não** é o id do lead |
| Mesma `idempotencia` e mesmo conteúdo | `201` | O mesmo `protocolo`, sem duplicar nada |
| Mesma `idempotencia` com outro conteúdo | `409` | `CONFLITO` (`detalhes.campo = "idempotencia"`) |
| Chave inexistente, malformada **ou** inativa | `400` | `CHAVE_INVALIDA`, "Formulário indisponível." — resposta única (sem oráculo de chaves) |
| Anti-robô reprovado | `400` | `VALIDACAO` (`detalhes.campo = "antiRobo"`) |
| Corpo ou `dados` inválidos | `400` | `VALIDACAO` com `detalhes.campo` (ex.: `dados.contato`); nunca o valor enviado |
| Corpo acima de 16 kB | `413` | `LIMITE` |
| Limite por IP ou por chave | `429` | `LIMITE` + cabeçalho `Retry-After` (segundos) |
| `Origin` de navegador fora de `CRM_ORIGENS_PUBLICAS` | `403` | `SEM_PERMISSAO` (sem cabeçalhos CORS) |
| Atendimento sem funil/fila utilizável | `503` | `INDISPONIVEL` (a causa interna vai só para o log, sem dado pessoal) |
| Falha inesperada | `500` | `INTERNO`; nada fica gravado (uma transação só) |

Todos os erros usam o envelope `{ erro: { codigo, mensagem, requestId, detalhes? } }`; `X-Request-Id` volta no cabeçalho; `Cache-Control: no-store`.

**CORS:** só as origens de `CRM_ORIGENS_PUBLICAS`, só `POST`/`OPTIONS` e `Content-Type`, nunca credenciais. Chamada sem `Origin` (servidor a servidor, proxy do site) segue. Atenção (plan-007 D2): o proxy do Vite/nginx repassa o `Origin` do navegador; a origem do site precisa estar na lista.

**Limites:** janela fixa (`CRM_PUBLICO_JANELA_MS`, padrão 10 min), contada no PostgreSQL (`captacao.limite_envio`). A chave do balde é um **HMAC-SHA256** (segredo `CRM_LIMITE_SEGREDO`) do IP ou da chave do formulário: o IP não fica em claro e, sem o segredo, o hash não se reverte por força bruta. Mesmo assim o hash é derivado de dado pessoal (o IP, LGPD): as linhas vencidas há mais de uma janela são apagadas por uma tarefa periódica do worker (`captacao.limites.limpar`, a cada 10 min), então a retenção é da ordem de **duas janelas** (20 min no padrão). Retenção formal e base legal seguem na pendência jurídica. Por IP (`CRM_PUBLICO_LIMITE_IP`, padrão 10) antes de ler o corpo: IPv4 por endereço, IPv4 mapeado (`::ffff:a.b.c.d`) como o IPv4 e IPv6 agrupado por prefixo /64. Por chave de formulário (`CRM_PUBLICO_LIMITE_CHAVE`, padrão 300) só **depois** de o anti-robô aprovar: a chave é pública, e envios sem token válido não podem esgotar o formulário de todos. O IP vem do `X-Forwarded-For` **só** quando a conexão chega de um proxy listado em `CRM_TRUST_PROXY` (padrão `loopback,uniquelocal`); o proxy do site deve repassar o `X-Forwarded-For` (plan-007 C7).

**Numa transação só:** recibo, idempotência, lead (base + tabela da jornada + contato normalizado), atribuição, responsável (`Distribuicao.atribuir` com a fila da chave), tarefa inicial, histórico de entrada e os eventos `LeadRecebido` (+ `LeadAtribuido`/`LeadNaReserva`) no outbox, só com ids. Dedupe D6: mesma jornada e conta + mesmo telefone (só dígitos; zero de tronco descartado; 10/11 dígitos ganham `55`) **ou** mesmo e-mail (minúsculas, sem espaços) → histórico (`REENVIO`) do lead existente. Mesmo contato em outra jornada ou conta → registro novo com aviso "possível mesmo contato" nos dois, sem fundir.

## Avisos internos e tempo real — contrato (implementado na T1.8, 03/12/2026)

**Fluxo (R4):** o evento (`LeadAtribuido`, `PrazoEstourado`, `LeadNaReserva`, `LeadRecebido` de reenvio, `UsuarioDesativado`) é consumido pelo outbox no **worker**, depois da transação do lead (falha de aviso nunca desfaz nem bloqueia o lead). O worker grava o aviso (`notificacoes.aviso`, canal `CRM`, único por evento+usuário) e faz `NOTIFY crm_tempo_real` com a carga `{usuarioId, tipo, id}` (só ids). A **API** mantém uma conexão dedicada de `LISTEN` (reconecta com espera de 500 ms a 30 s e, ao voltar, manda `ressincronizar` aos clientes) e entrega às conexões do usuário. Falha do `NOTIFY` só vai para o log (ids e código).

**Quem recebe (sempre filtrado pela visibilidade do lead no momento da entrega; quem não enxerga o lead não recebe):**

| Evento | Aviso | Destinatários |
| --- | --- | --- |
| `LeadAtribuido` | `LEAD_ATRIBUIDO` | o novo responsável |
| `PrazoEstourado` | `PRAZO_ESTOURADO` | responsável + gestores do lead (CEO e gestor da jornada/conta). Na redistribuição manual de tarefa já alertada, só o novo responsável |
| `LeadNaReserva` | `LEAD_NA_RESERVA` | CEOs, gestor da jornada/conta e o dono da reserva |
| `LeadRecebido` com `novoLead: false` em lead GANHO/PERDIDO | `LEAD_REENVIADO` | o responsável |
| `UsuarioDesativado` | — | sinal `desconectar`: a API fecha as conexões do usuário |

**REST** (Clerk, usuário ATIVO, `Cache-Control: no-store`, contratos em `packages/contracts/src/notificacoes.ts`):

| Rota | Entrada | Saída | Erros |
| --- | --- | --- | --- |
| `GET /api/crm/v1/notificacoes/avisos` | `limite` ≤ 50, `deslocamento`, `naoLidos?` (`"true"`/`"false"`); estrita | `{itens: [{id, tipo, canal: "CRM", leadId, criadoEm, lidoEm}], total, naoLidos, limite, deslocamento}` (só os de quem chama) | 400, 401, 403 |
| `POST /api/crm/v1/notificacoes/avisos/:id/lido` | — | o aviso (idempotente) | 400, 401, 403, **404 para aviso de outra pessoa** |
| `GET /api/crm/v1/operacao/outbox/falhou` (M8, só o CEO: `auditoria.ver`) | `limite`, `deslocamento` | `{itens: [{id, tipo, tentativas, ocorridoEm, ultimaTentativaAgendadaEm}], total, ...}` — **sem payload e sem `ultimoErro`** | 401, 403 |

**WebSocket `/api/crm/v1/tempo-real`** (mesmo servidor HTTP da API; biblioteca `ws`):

1. **Upgrade** recusado com HTTP antes de abrir: caminho diferente → 404; **qualquer query string** ou subprotocolo (`Sec-WebSocket-Protocol`) → 400 (o token nunca vai na URL); `Origin` fora de `CRM_ORIGENS_PERMITIDAS` ou ausente → 403; mais de 10 conexões do mesmo IP (IP pela regra do `trust proxy`, IPv6 por /64) → 429; mais de 2000 no processo → 503.
2. **Autenticação:** a primeira mensagem tem de ser `{"tipo":"autenticar","token":"<token do Clerk>"}` em até **5 s**. O token é verificado pelo mesmo adaptador do REST e exige perfil ATIVO no CRM. Resposta: `{"tipo":"autenticado","id":"<id da conexão>"}`. O cliente manda outro `autenticar` (mesmo usuário) antes de o token expirar; senão a conexão fecha no `exp`. Token sem `exp` válido é recusado (`SEM_SESSAO`) e, se mesmo assim a expiração chegar vazia ao servidor do tempo real, a conexão fecha (`SESSAO_INVALIDA`): nenhuma sessão fica aberta sem prazo.
3. **Cliente → servidor:** só `autenticar` e `{"tipo":"ping"}` (resposta `pong`). Qualquer outra coisa, binário, ou mensagem acima de 8 KiB fecha. Até 20 mensagens a cada 10 s.
4. **Servidor → cliente:** só `{tipo, id}` com `tipo` ∈ `autenticado` | `aviso` (id do aviso; o conteúdo vem do `GET /avisos` e do atendimento) | `ressincronizar` (refazer as consultas) | `pong`.
5. **Batimento** a cada 30 s: ping/pong do protocolo (sem pong → derruba) e releitura do perfil no banco (inativo → fecha).

| Código de fechamento | Significado | Cliente |
| --- | --- | --- |
| 1001 | servidor encerrando | reconecta |
| 1009 | mensagem grande demais | corrige |
| 1013 | Clerk indisponível | reconecta depois |
| 4000 | mensagem fora do protocolo | corrige |
| 4001 | sem `autenticar` no prazo | reconecta |
| 4008 | mensagens demais | reconecta com espera |
| 4401 | token inválido ou expirado | pega token novo e reconecta |
| 4403 | sem perfil ativo / desativado | **não** reconecta |

## Afiliados — rotas, capacidades e motivos (Fase 2, plano 005, implementado em 06 e 07/12/2026)

**Rotas do CRM** (prefixo `/api/crm/v1/afiliados`, Bearer do Clerk e perfil ativo; a permissão é conferida **antes** da validação do corpo; contratos em `packages/contracts/src/afiliados.ts`):

| Rota | Capacidade | Entrada | Efeito |
| --- | --- | --- | --- |
| `GET /criterios` | `afiliados.avaliar` | `incluirInativos` (opcional) | Lista critérios; a ficha pede só os ligados |
| `POST /criterios` | `afiliados.avaliar` | nome, descrição, ordem, ativo | Cria critério. Sem `ordem`, vai para o fim |
| `PUT /criterios/:id` | `afiliados.avaliar` | campos alteráveis | Altera critério |
| `POST /criterios/:id/desativar` | `afiliados.avaliar` | — | Desativa sem apagar; a marcação antiga continua no histórico |
| `POST /avaliacoes` | `afiliados.avaliar` | `leadId` | Abre a avaliação (idempotente) |
| `GET /avaliacoes/:leadId` | `afiliados.avaliar` | — | Resumo: estado, marcações, nota, entrevistas, decisões, liberação (sem observação) |
| `PUT /avaliacoes/:leadId/criterios/:criterioId` | `afiliados.avaliar` | `valor` (`ATENDE`, `NAO_ATENDE`, `NAO_SE_APLICA`), observação opcional | Marca critério; trava a avaliação |
| `POST /avaliacoes/:leadId/nota` | `afiliados.avaliar` | — | Recalcula a nota com a regra ativa (permitido em qualquer estado; a nota é apoio) |
| `GET /regras-nota/ativa`, `GET /regras-nota` | `afiliados.avaliar` | — | Regra ativa e histórico de versões |
| `POST /regras-nota` | `afiliados.avaliar` | pesos por resposta e `bonusMorno` | Publica **nova versão** (a anterior fica no histórico) |
| `POST /avaliacoes/:leadId/entrevistas` | `afiliados.avaliar` | `realizadaEm` (ISO com offset), `anotacoes` (até 4.000 caracteres) | Registra entrevista (201) |
| `POST /avaliacoes/:leadId/decisao` | `afiliados.avaliar` | `decisao` (`APROVAR`, `RECUSAR`, `PEDIR_COMPLEMENTO`), `frentes` (uuid[]), `motivo` | Decide. Só de `EM_AVALIACAO`. APROVAR emite `AfiliadoAprovado` |
| `POST /avaliacoes/:leadId/reabrir` | `afiliados.avaliar` | `motivo` (obrigatório) | Reabre de `APROVADO_AGUARDANDO_LIBERACAO` ou `RECUSADO`; `LIBERADO` não reabre |
| `POST /avaliacoes/:leadId/retomar` | `afiliados.avaliar` | — | Volta de `COMPLEMENTO_PEDIDO` para `EM_AVALIACAO` |
| `GET /contas-parceiro` | `afiliados.avaliar` | — | Contas de tipo `PARCEIRO` para direcionar (`id`, `nome`, `codigoFrente`) |
| `POST /avaliacoes/:leadId/liberacao` | `afiliados.liberar` | `observacao` (opcional, até 1.000 caracteres) | Confirma a liberação manual no Sistema Comercial (200) |

**Painel:** `GET /api/crm/v1/painel/afiliados` (período `inicio`/`fim`), capacidade `afiliados.avaliar`. Gestor de parceiro e atendente recebem 403 (ver [13](13-painel-e-kpis.md)).

**Capacidades (matriz do `acesso`):**
- `afiliados.avaliar`: CEO e `GESTOR_AFILIADOS`. Quem não a tem não vê o bloco Avaliação e recebe 403 (`SEM_PERMISSAO`).
- `afiliados.liberar`: **só o CEO**. Liberar é a ação de quem tem autoridade para registrar que o afiliado foi criado no Sistema Comercial. Não existe perfil novo para isso (decisão P2-A).

**Lead fora do alcance** responde `NAO_ENCONTRADO`, sem revelar que o lead existe. Lead de outra jornada responde `CONFLITO` com `AVALIACAO_SO_PARA_AFILIADO` ao abrir ou decidir, e a leitura da avaliação devolve `null`; o lead nunca ganha avaliação. `GET /avaliacoes/:leadId` também responde `null` quando a avaliação ainda não foi aberta.

**Motivos novos de `CONFLITO`** (todos em `MOTIVOS_ERRO`, com mensagem no catálogo do CRM; `todo_motivo_tem_mensagem` confere):

| Motivo | Quando |
| --- | --- |
| `AVALIACAO_SO_PARA_AFILIADO` | Lead de outra jornada |
| `CRITERIO_INATIVO` | Marcar critério desativado |
| `AVALIACAO_ENCERRADA` | Marcar critério em avaliação já decidida |
| `NOTA_SEM_REGRA_ATIVA` | Recalcular a nota sem regra ativa (abrir e obter continuam sem erro; a nota fica pendente) |
| `APROVAR_SEM_FRENTE` | Aprovar sem nenhuma conta de parceiro |
| `RECUSAR_SEM_MOTIVO` | Recusar sem motivo |
| `FRENTE_NAO_E_PARCEIRO` | Frente que não é conta de tipo `PARCEIRO` |
| `AVALIACAO_JA_DECIDIDA` | Decisão em avaliação que já saiu de `EM_AVALIACAO` (inclusive `COMPLEMENTO_PEDIDO`) |
| `AVALIACAO_NAO_REABRE` | Reabrir avaliação `LIBERADO` ou em outro estado sem reabertura |
| `AVALIACAO_SEM_COMPLEMENTO` | Retomar sem estar em `COMPLEMENTO_PEDIDO` |
| `LIBERAR_SEM_APROVACAO` | Liberar sem estar em `APROVADO_AGUARDANDO_LIBERACAO` |
| `LIBERACAO_JA_CONFIRMADA` | Liberar de novo (a unicidade por avaliação barra a corrida) |

**Dados pessoais nesta fase:**
- **Nenhum campo de CPF** no schema nem nos contratos. O teste `nenhum_campo_cpf_na_fase_2` varre o `schema.prisma` e os contratos; o teste de contratos (`packages/contracts/test/sem-cpf.test.ts`) remove comentários antes da busca e exige que o removedor reconheça literal de regex. CPF fica para a formalização, em plano próprio (D9 do plano 005, **PENDENTE** do texto jurídico).
- Entrevista, observação de liberação, motivo de recusa e de reabertura são **texto livre**: não vão a log, evento, auditoria técnica, toast nem URL. Os testes `entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento` e `afiliado_aprovado_so_com_ids` cobrem isso.
- A observação da liberação **não volta pela API**: a resposta traz só `confirmadaPor` e `confirmadaEm`.
- A auditoria grava só ids, enums e contagens (ex.: `AFILIADO_LIBERADO` com `liberacaoId`; `nota_calculada` com `notaId`, `regraVersao`, `total`).

## Portal do parceiro — rotas, capacidade e motivos (Fase 3, plano 006, implementado em 07/12/2026)

**Rotas do portal** (`/api/portal/v1`, Bearer do Clerk do portal e conta de portal `ATIVA` no CRM; contratos em `packages/contracts/src/portal.ts`; leituras com `Cache-Control: no-store`):

| Rota | Nível | Efeito |
| --- | --- | --- |
| `GET /sessao` | todos | Conta e nível atuais. Sem e-mail |
| `GET /resumo` | todos | Período (7, 30 ou 90 dias; padrão 30), comparação com o período anterior, funil, vendas e landings |
| `GET /funil` | todos | Uma linha por campanha da conta (ou a escolhida) |
| `GET /landings` | todos | Landings da conta |
| `GET /vendas` | todos | Vendas registradas da conta no período, sem dado pessoal |
| `GET /avisos`, `POST /avisos/:id/lido` | todos | Avisos da conta; marcar como lido |
| `GET /leads`, `GET /leads/:id` | 2 e 3 | Leads **entregues** à conta, com nome, telefone e e-mail (ver LGPD). Lead de outra conta responde `NAO_ENCONTRADO`. Nível 1 responde `SEM_PERMISSAO` |
| `POST /leads/:id/etapa` | 3 | Mover a etapa de lead entregue. Ganho não passa por aqui |
| `POST /leads/:id/venda` | 3 | Registrar venda: `etapaGanhoId` e `valorCentavos` (inteiro maior que zero, obrigatório) |

**Rotas do CRM ligadas ao portal** (Bearer do Clerk e perfil ativo):

| Rota | Quem | Efeito |
| --- | --- | --- |
| `POST /api/crm/v1/atendimento/leads/:id/entregar` | quem trabalha leads (`soQuemTrabalhaLeads`) | Entrega lead `COMPRADOR_PARCEIRO` à conta de parceiro. Grava `entregue_em` e `entregue_por_id` e emite `LeadEntregue` (só ids) |
| `POST /api/crm/v1/atendimento/leads/:id/corrigir-etapa` | quem trabalha leads (`soQuemTrabalhaLeads`) | Corrige a etapa com motivo, auditado. Corrigir para Ganho **não cria venda** nesta fase |
| `GET /api/crm/v1/contas-portal` | CEO | Lista as contas de portal e seus estados |
| `POST /api/crm/v1/contas-portal` | CEO | Convida: cria a conta `CONVIDADA` e envia o convite pela outbox |
| `POST /api/crm/v1/contas-portal/:contaId/liberar` | CEO | Libera a conta (`ATIVA`). Se a conta voltar a `CONVIDADA` sem vínculo, o convite é reenviado |
| `POST /api/crm/v1/contas-portal/:contaId/bloquear` | CEO | Bloqueia a conta e revoga as sessões dela no Clerk |

**Capacidade:** `portal.gerenciar` fica **só com o perfil CEO** (matriz de capacidades do `acesso`). Gestor de parceiro, gestor de afiliados e atendente não a têm. A permissão é conferida antes de validar o corpo.

**Venda e entrega:** venda nasce com origem `PORTAL` (pelo parceiro) ou `GESTOR`. Uma venda ativa por lead (índice único em `leadAtivoId`). Quando o lead sai de Ganho, a venda é cancelada. Ir para Ganho pelo portal exige valor (`VENDA_EXIGE_VALOR`) e nada muda se faltar.

**Motivos novos de `CONFLITO`** (em `MOTIVOS_ERRO`, com mensagem no catálogo do CRM):

| Motivo | Quando |
| --- | --- |
| `CONTA_SEM_NIVEL_PORTAL` | Convidar conta sem nível de portal definido |
| `CONTA_PORTAL_JA_EXISTE` | Vincular conta que já tem vínculo de portal |
| `LEAD_JA_ENTREGUE` | Entregar lead que já foi entregue |
| `LEAD_ENCERRADO` | Entregar lead que não está aberto, ou mover pelo portal um lead encerrado |
| `JORNADA_SEM_ENTREGA` | Entregar lead que não é de `COMPRADOR_PARCEIRO` |

Dois motivos usam outros códigos: `LEAD_COM_PARCEIRO` responde `SEM_PERMISSAO` (o CRM interno não move lead que está com o parceiro, nem o CEO); `VENDA_EXIGE_VALOR` responde `VALIDACAO`, no campo `valorCentavos`, quando o parceiro tenta ir para Ganho sem valor.

**Regra de dado pessoal no portal:**
- Nível 1 não recebe dado pessoal em nenhuma resposta, nem nos avisos (teste `nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta`).
- Níveis 2 e 3 recebem nome, telefone e e-mail **só dos leads entregues** à conta. Base legal e aceite estão **PENDENTE (jurídico)**.
- Aviso de lead novo sai sem dado pessoal. O link de e-mail para o portal não leva dado na URL (teste `email_nivel2e3_com_link_para_portal_sem_dado_no_url`).
- Logs e eventos levam só ids e códigos.

**Separação de sessões:** token do portal não acessa `/api/crm`, e token do CRM não acessa `/api/portal` (testes `sessao_portal_nao_acessa_rotas_do_crm` e `sessao_crm_nao_acessa_rotas_do_portal`).

## Autenticação

- **`Authorization: Bearer <token do Clerk>`**, verificado no servidor a cada requisição. Sem cookie de sessão próprio, então sem CSRF clássico; se algum fluxo passar a usar cookie, entra proteção CSRF (ADR §3).
- **Usuários internos:** Google + usuário/senha, **2FA obrigatório** para todos (DEFINIDO). RECOMENDADO: cadastro do Clerk só por convite; o CEO convida (T0.4).
- **Portal:** **um login por empresa parceira**, gerenciado pelo Clerk; o admin do CRM libera ou bloqueia. As contas de portal ficam num espaço separado. Resolvido na Fase 3 (07/12/2026): o portal tem **app próprio no Clerk** ("Portal do Parceiro Mosaico"), separado do app do CRM, e só a instância de desenvolvimento existe hoje. O cadastro é restrito: quem entra é a conta que o CEO liberou. Produção pendente (`docs/pendencias.md` §6).
- **Papel e escopo vêm sempre do banco do CRM**, nunca do Clerk, do token ou do navegador:
  - usuário autenticado no Clerk **sem perfil ativo no CRM é negado**;
  - papel enviado pelo cliente é ignorado (teste `papel_do_cliente_ignorado`);
  - **conta de portal nunca acessa `/api/crm`** (testes `conta_de_portal_nao_entra_no_crm` e `sessao_portal_nao_acessa_rotas_do_crm`).
- O gestor por parceiro **não tem acesso ao portal** na Fase 3: o portal é por conta, e só o CEO libera as contas (`portal.gerenciar`). Se o gestor passar a ver o portal das carteiras dele (spec §6.1), é decisão para a fase seguinte, sem misturar as sessões.

## Perfis internos

| Perfil | Pode | Escopo |
| --- | --- | --- |
| `CEO` (CEO/gestor geral) | Ver e configurar tudo; convidar usuários; liberar contas de portal; recebe a `FilaReserva` | Todas as contas |
| `GESTOR_PARCEIRO` | Leads, métricas e portal das contas da carteira dele; redistribuir; corrigir etapa com motivo auditado | Contas da carteira |
| `GESTOR_AFILIADOS` | Avaliar, aprovar, recusar e direcionar afiliados; editar critérios; atender a central | Jornada `AFILIADO` |
| `ATENDENTE` | Trabalhar leads e conversas atribuídos a ele ou às filas dele | Filas dele |

**Carteira do gestor de parceiro (DEFINIDO pelo controlador do plano, 06/12/2026):** só aceita contas **de PARCEIRO existentes**. A conta INTERNA (Mosaico) daria ao gestor os leads de afiliados e de empresas. Uma regra única (`validarCarteira`, porta `VerificadorDeContas.conferirCarteira`, uma consulta `IN` no catálogo) vale para o convite, para a troca de perfil (`PATCH /usuarios/:id/perfil`) e para `PATCH /usuarios/:id/contas`; conta inexistente ou interna volta `400 VALIDACAO` com `detalhes.campo = "contas"`, e a troca de perfil audita as contas anteriores e novas (só ids). A tela de usuários oferece só contas de parceiro.

Toda verificação passa por `Acesso.exigir(usuario, capacidade, escopo?)` no servidor (T0.4). A matriz completa de capacidades sai do plano da Fase 0.

## Níveis do portal (`NivelPortal`)

Escolhido pelo admin para cada parceiro (DEFINIDO). Toda consulta e ação do portal passa por `PoliticaPortal.filtrar(sessao, consulta)` e `PoliticaPortal.permitir(sessao, acao, alvo)`.

| Nível | Vê | Pode alterar |
| --- | --- | --- |
| `1_AGREGADO` | Só números agregados: acessos, leads, conversões e vendas por landing, nicho e campanha. **Nenhum dado pessoal em nenhuma resposta** (inclusive avisos por e-mail e WhatsApp) | Nada |
| `2_LISTA` | Agregados + lista dos leads dele, somente leitura | Nada |
| `3_STATUS` | Idem + atualização de status dos leads **entregues a ele** | Marcar contatado, proposta, vendeu (com valor) ou perdeu |

- **Isolamento:** toda leitura e escrita é filtrada pela conta da sessão, no servidor.
- **Recurso de outro parceiro responde "não encontrado"**, nunca "sem permissão" (Foco de revisão nº 1).
- Selo Ativo/Passivo e dados internos da Mosaico nunca aparecem no portal.

## Erros

Formato RECOMENDADO (final na T0.3):

```json
{ "erro": { "codigo": "CONFLITO", "mensagem": "Texto seguro para a pessoa.", "requestId": "…" } }
```

- Categorias obrigatórias: validação, sem sessão, sem permissão, não encontrado, conflito, limite (`LIMITE`) e indisponível. Mapeamento HTTP em [04](04-padroes-de-codigo.md).
- Campos inválidos podem vir listados por nome de campo, sem ecoar o valor enviado.
- Nunca: stack trace, SQL, nome de tabela, id interno sequencial ou indício de que um contato já existe.
- O `requestId` também vai no cabeçalho da resposta e nos logs, para cruzar suporte e monitoramento.

## Idempotência

| Onde | Como |
| --- | --- |
| Porta pública de leads | Chave de idempotência enviada pelo cliente + hash do conteúdo. Mesma chave e mesmo conteúdo → mesmo `protocolo`, sem duplicar. Mesma chave com outro conteúdo → `CONFLITO` |
| Reenvio com chave nova, mesma jornada e conta | Vira histórico do mesmo lead (regra de domínio, não de HTTP) |
| Webhooks | Deduplicação pelo id do evento ou da mensagem do provedor |
| ECOA e Lead Ads | Repetição idempotente (testes `ecoa_repetido_idempotente`, `lead_ads_repetido_idempotente`) |
| Manipuladores do outbox | Rodam uma vez por evento, mesmo com executores concorrentes |
| Entregar lead e registrar venda (Fase 3) | Sem chave de idempotência por ação. Protegidos pelo estado do lead dentro da transação (entregar de novo responde `LEAD_JA_ENTREGUE`; segunda venda responde `LEAD_JA_NA_ETAPA`) e pelo índice único de venda ativa por lead. Chave por ação continua RECOMENDADA para as próximas fases |

**Sucesso só depois do commit.** Falha na gravação → erro, e nenhum evento registrado.

## Limites

- **Corpo:** `express.json({ limit })` com limite por grupo de rotas (implementado): **100 kB** nas rotas do CRM (`/api/crm`, `app.ts`) e **16 kB** na porta pública (`LIMITE_CORPO_PUBLICO`).
- **Paginação:** obrigatória em toda listagem, no máximo **50** itens por página (`limiteMaximoListagem`), padrão 20.
- **Requisições:** limite na porta pública de leads e nos webhooks, guardado no PostgreSQL agora e no Upstash depois; soma-se ao limite da Cloudflare. Excedeu → `LIMITE` (429) com indicação de quando tentar de novo.

## Webhooks

- Assinatura ou segredo **validado antes de qualquer processamento**, sobre o **corpo bruto preservado**.
- Deduplicação por id; resposta rápida (grava e enfileira; o trabalho fica no worker).
- Verificação conforme a documentação atual de cada provedor (consultar na fase). Para a Z-API, a autenticidade depende do que ela oferece (T4.1, `[PENDENTE]`).
- ECOA: credencial de integração; formato técnico `[PENDENTE]`, atrás de um mapeador substituível (T5.4).
- Sistema Comercial: eventos assinados (Fase 7); contrato `[PENDENTE]`.

## Outras proteções (ADR §3)

- Helmet com CSP; `x-powered-by` desligado; `frame-ancestors 'none'` nos dois apps.
- CORS por lista fechada: `crm.`, `portal.`, as origens das landings e do site. Nada de `*`.
- `trust proxy` ajustado à topologia Cloudflare Tunnel.
- Chamadas para fora só para hosts fixos (ViaCEP, Meta, Z-API, Resend, Clerk). Nunca para URL vinda do usuário.
- IDs públicos opacos (UUID).
- CRM e portal `noindex`; landings `noindex` em homologação.
- Tokens de conexão (Meta e outros) nunca expostos ao cliente (teste `token_de_conexao_nunca_exposto_ao_cliente`).
- Mídia por URL assinada, com tipo e tamanho validados; **sem upload de SVG ou HTML livre**.

## Dados pessoais e LGPD

### Pendências jurídicas (bloqueiam a captação real)

Base legal, texto de aceite nas landings, compartilhamento de dados pessoais com o parceiro (portal níveis 2 e 3), retenção e uso de IA nas conversas estão **PENDENTE (jurídico)** (spec §3 e §11). Referência de perguntas: `../../Site-Mosaico/docs/juridico-perguntas-para-advogado.md`.

- **A captação real só liga com o texto aprovado e versionado.** Cada aceite registra a versão do documento aceito.
- O processo de atendimento aos direitos do titular (acesso, correção, exclusão) e os prazos de retenção vêm do parecer jurídico. Não invente prazos.

### Regras que já valem

- **Minimização:** telefone, CEP, CNPJ opcional de empresas; **CPF só na formalização do afiliado aprovado**; **sem cartão** (ADR §1).
- **CPF** criptografado em nível de campo, com a chave fora do banco, e exibido mascarado.
- **Fora de logs e do Sentry:** scrubbing ligado, **Session Replay desligado**, nenhum dado pessoal em mensagens de log, erros ou breadcrumbs. Logs usam IDs opacos.
- **Fora de URLs:** nada de nome, telefone ou e-mail em parâmetros, inclusive nos links dos e-mails para o portal (teste `email_nivel2e3_com_link_para_portal_sem_dado_no_url`).
- **Auditoria:** quem viu, alterou, liberou ou exportou o quê, sem dado pessoal em texto livre. No portal, a auditoria registra a **conta** da empresa (login compartilhado; risco registrado no spec §10, item 5).
- **Banco:** a aplicação usa um papel do Neon sem permissão de DDL; as migrations rodam com outro papel, só no CI/deploy. Restauração a um ponto no tempo em produção, com teste de restauração documentado antes de ir ao ar.
- **Medição nas landings:** GTM/Pixel só depois do consentimento; IDs de medição validados por formato no CMS, nunca HTML ou script livre.

### Bot de IA (Fase 4)

- Responde **só** com a base de perguntas e respostas aprovada e os documentos aprovados, citando a fonte internamente.
- Nunca inventa preço, comissão, prazo ou garantia; nunca promete renda ou resultado.
- Passa ao humano em preço, comissão, contrato, reclamação, quando não sabe e quando pedem.
- Toda resposta automática fica marcada como do bot; perguntas sem resposta ficam registradas para o gestor.
- O envio de conversas a um provedor de IA depende do parecer jurídico sobre uso de IA.

## Quem revisa

Toda mudança em rotas, autenticação, perfis, níveis do portal, webhooks, dados pessoais ou dependências passa pelo subagente `revisor-seguranca` ([12](12-fluxo-de-trabalho.md)).
