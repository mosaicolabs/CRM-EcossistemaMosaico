# Pendências — CRM Operação Mosaico

Decisões abertas que dependem de outra pessoa. Fontes: [spec §11](spec.md) (e as marcas PENDENTE ao longo do spec), [ADR-001 §5](adr-001-stack.md) e o plano mestre. Nada aqui foi decidido pela documentação: cada item aguarda o responsável indicado (por papel). Ao resolver, registre a data, a decisão e a fonte, e mova o resultado para o documento da área.

Levantado em 02/12/2026. Atualizado em 03/12/2026, no fechamento da Fase 0 (seções 7 a 9 e itens marcados como resolvidos), e em 04/12/2026, no fechamento da Fase 1 (Tarefa L do `plans/plan-003-fase-1-captura-fila.md`: seções 10 e 11, M5/M8 na seção 9 e itens das seções 3 e 5).

Etiquetas (ver `../../docs/GOVERNANCA.md`): **PENDENTE** = depende de confirmação; **RECOMENDADO** = proposta do agente, pode mudar; **DEFINIDO** = decisão expressa do usuário.

## 1. Usuário (responsável pelo produto)

| Item | Bloqueia | Origem |
| --- | --- | --- |
| ~~Aprovar o ADR-001 (stack)~~ **Resolvido em 02/12/2026** ("Aprovo o ADR") | — | ADR, plano mestre T0.1 |
| ~~Revisão final do branch `fase-0-fundacao` e decisão de fazer o merge na `main`~~ **Resolvido em 03/12/2026** (Fase 0 na `main`, PR #1) | — | plan-002 |
| Revisão final do branch `fase-1-captura-fila` (Opus), rodada única de correções, push e PR para a `main` com autorização | Fase 2 | plan-003, Tarefa L |
| Confirmar o nome final do produto e da pasta (`CRM-Operacao-Mosaico/` era o RECOMENDADO e já foi criado) | — | Spec §11 |
| Autorizar cada conta e acesso real no momento da fase que precisar (ver §6) | Fases 0 a 7, conforme o serviço | Spec §11, ADR §5 |

## 2. Jurídico / privacidade

Bloqueiam a **captação real** e a ida para produção. Perguntas de referência em `../../Site-Mosaico/docs/juridico-perguntas-para-advogado.md`.

| Item | Bloqueia | Origem |
| --- | --- | --- |
| Base legal para tratar os dados dos leads em cada jornada | Produção de qualquer fase | Spec §3, §11 |
| Texto de aceite nas landings e no site, versionado | Captação real (Fases 1 e 5) | Spec §3, §6.7 |
| Texto de privacidade de cada landing | Publicação de landings (Fase 5) | Spec §6.7 |
| Compartilhamento de dados pessoais com o parceiro (portal níveis 2 e 3, avisos) | Portal em produção (Fase 3) | Spec §3, §11 |
| Retenção de dados pessoais e processo de direitos do titular | Produção; backups e retenção (ADR §3) | Spec §11, ADR §3 |
| Uso de IA nas conversas de WhatsApp | Bot de IA em produção (Fase 4) | Spec §3, §11 |

## 3. Gestão comercial da Mosaico

| Item | Bloqueia | Origem |
| --- | --- | --- |
| Horários de atendimento por fila e horário de trabalho dos atendentes. **PENDENTE.** Desde a Fase 1 são configuráveis na tela, sem valor de fábrica (D4); os valores reais não foram informados | Ativar filas (T1.2) | Spec §6.4, §11 |
| Prazo de primeiro contato por fila (sem padrão inventado: a fila não ativa sem ele). **PENDENTE** (configurável na tela desde a Fase 1) | Ativar filas (T1.2) | Spec §11, plano T1.2 |
| **Calendário de feriados** no horário útil. **PENDENTE.** Fora do escopo da Fase 1 por decisão do plan-003: o cálculo considera só os dias e horários configurados, e feriados contam como dia útil (texto dos KPIs em [13](13-painel-e-kpis.md)) | Prazos e KPIs exatos em feriado | plan-003, "Fora do escopo" |
| Limite de "dias parado" de um lead e metas do painel. **PENDENTE** (a tela mostra "Metas: [PENDENTE]") | KPIs de metas (T1.9 em diante) | plan-003, Tarefa K |
| Critérios iniciais da avaliação de afiliados e a regra da nota (pesos, bônus "morno") | Avaliação real (Fase 2) | Spec §6.5, §11 |
| Texto do aviso de horário de retorno do bot | Bot fora do horário (T4.3) | Spec §6.4, plano T4.3 |
| Base inicial de perguntas e respostas e documentos aprovados para o bot | Bot de IA (T4.4) | Spec §6.4 |
| Valores e regras reais de comissão por parceiro/oferta e papel | Comissões (T7.3) | Spec §6.9, §11 |
| Modelos de proposta e preços dos serviços Mosaico | Propostas de serviço (T7.2) | Spec §6.9 |
| Modelos de mensagem para fora (e-mail, WhatsApp, portal), revisados pela marca | Avisos ao parceiro (T3.5, T4.6) | Spec §6.10 |

## 4. Integrações com terceiros

| Item | Responsável | Bloqueia | Origem |
| --- | --- | --- | --- |
| Contrato de integração com o Sistema Comercial: eventos de proposta e contrato fechado, criação de usuário, fonte de verdade da comissão | Responsável pelo Sistema Comercial + usuário | T7.4 (liberação automática e vendas de afiliados) | Spec §6.9, §11 |
| Formato técnico da API do ECOA (o conteúdo já está definido: empresas interessadas em anunciar na Rádio 88) | Rádio 88 / ECOA + responsável técnico | T5.4 | Spec §11 |
| Autenticidade dos webhooks da Z-API (o que o provedor oferece) | Responsável técnico, na Fase 4 | T4.1 | Plano T4.1 |

## 5. Decisões técnicas da implementação (arquiteto, no plano da fase)

Não dependem de terceiros, mas precisam ser fechadas e registradas no plano indicado.

| Item | Quando | Origem |
| --- | --- | --- |
| ~~Suporte do Prisma a vários schemas~~ **Resolvido na Fase 0:** Prisma 7 com `schemas`/`@@schema` (`acesso`, `auditoria`, `infra`) | — | ADR §2 |
| ~~Comandos, projeto Docker e portas~~ **Resolvido na Fase 0:** ver `AGENTS.md` e [11](11-ambiente-e-deploy.md) | — | — |
| ~~Local do kernel e worker~~ **Resolvido na Fase 0:** `packages/kernel`; o worker é o segundo ponto de entrada de `apps/api` (desvio D4) | — | ADR §2 |
| ~~Códigos de erro e envelope~~ **Resolvido na Fase 0:** `{"erro":{"codigo","mensagem","requestId"}}` com os códigos do kernel | — | Plano mestre |
| ~~Biblioteca exata da fila sobre o PostgreSQL~~ **Resolvido na Fase 1 (Tarefa A, 03/12/2026):** pg-boss 12.38.2, schema `infra_fila`, adaptador `FilaDeTarefasPgBoss` | — | ADR §1, plan-003 |
| Hostname da API (**PENDENTE**). Prefixos resolvidos na Fase 1: `/api/crm/v1`, `/api/publico/v1` e o WebSocket `/api/crm/v1/tempo-real`; corpo da porta pública 16 kB; listas paginadas com teto por rota | Plano da VPS | [09](09-contratos-api-e-seguranca.md) |
| Gerar ou não OpenAPI a partir dos schemas Zod. **PENDENTE:** continua não decidido na Fase 1; os contratos ficam em `packages/contracts` | Fase 2 ou antes da integração com terceiros | [09](09-contratos-api-e-seguranca.md) |
| ~~Testing Library nos testes de componente~~ **Resolvido na Fase 0:** `@testing-library/react` + jsdom | — | [10](10-testes-e-qualidade.md) |
| Como o Clerk atende "um login por empresa" num espaço separado do CRM interno | Fase 3 | ADR §1, §4 |
| Modelo de IA do bot e forma de indexar os documentos | Fase 4 | ADR §1, spec §9 |
| Fonte da contagem de acessos das landings (contador próprio agregado ou API de analytics) | T5.3 | Plano T5.3 |
| Onde o HTML da landing é gerado (API depois do commit ou worker) | Fase 5 | [03](03-arquitetura.md) |

## 6. Contas e recursos externos (usuário autoriza; ações externas)

Cada um só com autorização expressa, no momento da fase que precisar dele (ADR §5):

- [ ] repositório privado na organização mosaicolabs;
- [ ] projetos e branches no Neon (homologação e produção);
- [x] aplicação no Clerk, **só a instância de desenvolvimento** (autorizada em 02/12/2026, D2): app "CRM Operação Mosaico" `app_3MwJ3D8zO3MeZXSljW85QrzwGxL`, instância `ins_3MwJ36tAfVoM2WKOUzJlKIwui7J`. Cadastro restrito (convite), MFA obrigatório (TOTP + códigos de backup), login por e-mail/usuário + senha; login com Google **desligado** em 03/12/2026 por decisão do usuário. A instância de **produção** continua pendente;
- [x] aplicação do **portal** no Clerk, **só a instância de desenvolvimento** (07/12/2026, autorizada): app "Portal do Parceiro Mosaico", separado do app do CRM. Cadastro restrito, login por senha, login com Google desligado, MFA não exigido. As chaves ficam no `.env` do responsável (nenhum valor neste documento). A instância de **produção** do portal está pendente;
- [ ] Cloudflare: Tunnel, Pages, Worker, R2, Turnstile, DNS curinga `*.mosaicovende.com.br`;
- [ ] configuração da VPS Hostinger;
- [ ] Resend com domínio verificado;
- [ ] conta Z-API (um número);
- [ ] apps no Meta (Meta Business);
- [ ] projeto no Sentry.

## 7. Designer da marca e usuário (levantadas nas guidelines, 02/12/2026)

Surgiram ao escrever [05](05-design-system.md) e [08](08-acessibilidade-e-responsividade.md). Decidir na T0.5; o último item é do usuário.

| Item | Por quê |
| --- | --- |
| Cor do texto do botão primário laranja | Branco sobre `#F25017` dá 3,54:1, abaixo do AA para texto de tamanho de botão. Recomendado: tinta escura (4,88:1) |
| Valores dos tints de laranja, dos neutros e das cores de status (aviso e info sem ciano) | Tokens funcionais; o ponto de partida é `../../marca/tokens-referencia.json` |
| Cantos (retos como no site, ou 6px/8px como no `tokens-referencia.json`) | Não definido no spec |
| Variante do logo para fundo claro | Não existe variante oficial escura; hoje o logo só aparece sobre laranja ou grafite |
| Área clicável mínima de 24×24px para ações secundárias em linhas de tabela no desktop | A regra do workspace é 44px; a exceção é RECOMENDADA para tela densa |
| Portal no celular (abaixo de 768px) | O CRM e o portal priorizam 1280–1920 e 768; parceiros podem acessar pelo celular |

## 8. Designer da marca (levantadas na Fase 0, 03/12/2026)

Os valores abaixo estão no código como **tokens funcionais provisórios** (`packages/ui/src/estilos/tokens.css`), não como cores oficiais. Fontes: revisão do `guardiao-da-marca` nas Tarefas G e H do plan-002.

| Item | Situação na Fase 0 |
| --- | --- |
| Cor do texto sobre o laranja `#F25017` (D3) | Provisório `#141414` (5,21:1). Branco dá 3,54:1 e reprova AA em texto de botão |
| Neutros e grafite | Provisórios (grafite, borda `#858585`, fundos); o manual não define |
| Amarelo de apoio | Não usado; o hex está PENDENTE no manual |
| Variante do logo para fundo claro | Não existe; o logo só aparece sobre laranja ou grafite |
| Suavidade da interface: borda, sombra, raio e tints de laranja | Provisórios |
| Tema da tela de login do Clerk (`SignIn`): `appearance.variables` completo, o degradê do botão primário (padrão do Clerk, contra a regra "sem gradientes") e o selo "Secured by Clerk" | Pendente; o degradê e o selo vêm do Clerk |
| Favicon 16 e 32 px | Pendente |
| Alvo de toque de 44 px em todos os controles | Nem todos atingem 44 px (ver seção 9) |
| Azul de informação (status "info" sem ciano) | Provisório |

## 9. Dívida técnica da Fase 0 (para a revisão final do branch)

Pontos menores adiados pelas revisões das Tarefas A a H do plan-002. Nenhum bloqueia a Fase 0; cada um deve ser corrigido, aceito ou movido para um plano.

**Regra de negócio a registrar na Fase 1:** `GESTOR_PARCEIRO` é *fail-closed* sem `contaId`. Um perfil com escopo de contas precisa de `contaId` em toda checagem, inclusive em `painel.ver`; sem ela, a resposta é `SEM_PERMISSAO` (regra 4 do `AGENTS.md`). O plano da Fase 1 precisa definir como o painel do gestor de parceiro passa a conta.

**Dependências (`pnpm audit`, 03/12/2026):** o alerta alto do `effect` (GHSA-7589-6fvf-x4pw) foi resolvido com `pnpm.overrides` (`effect` 3.22.1). **Revisar o override** quando o Prisma subir a própria dependência de `effect` para ≥ 3.22.1: aí o override sai. Fica 1 alerta moderado (`@stablelib/ed25519` via `@clerk/express`, sem correção publicada); rever a cada atualização do Clerk.

**Revisão final do branch (03/12/2026):** corrigidos M1 (regra `casos-de-uso-so-dominio-e-kernel`), M3 (Clerk inacessível vira 503 `INDISPONIVEL`), M7 (estado no `AGENTS.md`) e M8 (log de erro ao virar `FALHOU`). O I1 (capturas com dados pessoais) saiu do escopo: as capturas foram apagadas do git e do disco por decisão do usuário, e `evidence/` está no `.gitignore`. Ficam adiados (achados em `.superpowers/sdd/plan-002-fase-0-fundacao/final-review.md`):

| Achado | Item | Quando |
| --- | --- | --- |
| M2 | Limite de requisições do `/api/crm` só por IP (equipe atrás do mesmo NAT divide o balde). Parte resolvida na T1.4 (03/12/2026): `CRM_TRUST_PROXY` passou a ser lista de proxies confiáveis (padrão `loopback,uniquelocal`; saltos recusados em produção). Falta conferir a lista na topologia real (Tunnel/VPS) | Antes da homologação |
| M4 | Duas leituras do usuário por requisição autenticada (`jaVinculado` + `ObterUsuarioAtual`) | Quando houver métrica |
| M5 | ~~Primeiro login sem convite toma a trava de administração a cada requisição.~~ **Resolvido na rodada de correções da revisão final (06/12/2026):** `ObterUsuarioAtual` procura o convidado pelo e-mail antes de travar e só trava (e reconfere sob a trava) quando existe um `CONVIDADO`; o `IdentidadeClerk` lembra o e-mail por 60 s, então quem não tem convite não custa uma chamada ao Clerk por requisição nem a trava. Testes `login_sem_convite_nao_toma_trava_de_administracao` e `repete_requisicao_do_mesmo_usuario_nao_chama_o_clerk_de_novo_dentro_do_ttl` | Fechado |
| M6 | CSP do build nunca rodou num navegador (`vite build && vite preview` + login no BrowserOS neo) | Portão antes do deploy |
| ~~M8 (resto)~~ | ~~Painel ou consulta dos eventos do outbox em `FALHOU`~~ **Resolvido na Fase 1 (Tarefa H, 03/12/2026):** `GET /api/crm/v1/operacao/outbox/falhou`, só o CEO, sem payload e sem `ultimoErro`. Ainda não há tela no CRM para essa consulta | — |

| Área | Item |
| --- | --- |
| Monorepo (A) | `dependsOn: ["^build"]` nas tarefas do turbo quando houver dependência de build entre pacotes |
| Kernel (C) | `desfazer` não protege contra um undo que lança; sem teste de ordem inversa; `Transacao` utilizável depois de `executar`; `falha` fixo em `ErroDeDominio`; tsconfig do kernel usa `types: node` sem declarar `@types/node` |
| Infra/outbox (D) | `globalSetup` vale para toda a API (separar projetos do Vitest); `ultimoErro` pode guardar dado pessoal vindo da mensagem de uma biblioteca (rever na Fase 1); relógio da aplicação vs `now()` do banco; índice parcial para o ramo `travadoAte`; sem teste de renovação de trava por item em lote ≥ 2; trava por timestamp (um token uuid resiste melhor a diferença de relógio); reclaim abaixo do limite reexecuta sem backoff |
| Acesso (E) | convite pendente no Clerk não é revogado ao desativar um `CONVIDADO`; auditoria de troca de perfil sem a carteira; ator não relido dentro da transação (a API relê por requisição); eventos com `usuarioId: string` em vez de `Id`; trava do adaptador em memória sem espião; `vincular` sem mapear P2002; espião de lock com subasserção trivial; `TRUNCATE` do outbox repetido nos testes |
| API (F) | o `migrate deploy` dos testes roda no globalSetup e pode oscilar sob o turbo (sugestão: uma tarefa `db:preparar-teste` sem cache); desligamento sem timeout; `getUser` chamado para logins de estranhos (o cadastro já é restrito); argumentos da CLI `criar-primeiro-ceo` visíveis no `ps`; log de rota desconhecida em 401/404/429; sem teste do fallback de `req.log` |
| Design system (G) | duplicata de token comparada com maiúsculas/minúsculas enquanto o filtro ignora; mensagem aponta o token errado quando falta `;` no meio do bloco; `components.json` omitido (decisão registrada) |
| CRM (H) | `envPrefix` do Vite funciona por prefixo; `VITE_API_URL` sem validar origem nem https; `signOut` duplo; 403/5xx tratados só no `/eu`; cache do `/eu` não limpo no 403; `.env.local` fora do hash do turbo; lacunas nos testes de CSP e build; meta CSP antes do `charset` |
| CRM, marca (H) | `appearance.variables` incompleto (hex duplicados); alvo de toque de 44 px; tela "Sem acesso" sem `<main>`; menu em 390 px; texto de desenvolvedor na tela de configuração ausente; anel de foco duplo (outline azul do navegador + anel laranja); mensagem do Clerk "New sign-ups are currently restricted" em inglês; degradê no botão primário do Clerk. (O item "botão Google confunde convidados sem vínculo" perdeu o efeito: o Google foi desligado em 03/12/2026) |

## 10. Decisões da Fase 1 que dependem do usuário (levantadas em 03 e 04/12/2026)

Saíram da execução do `plans/plan-003-fase-1-captura-fila.md`. O código já segue a opção indicada; cada item espera a confirmação ou a troca pelo usuário. Fonte: `.superpowers/sdd/plan-003-fase-1-captura-fila/progress.md` (ledger) e os relatórios das tarefas.

| Etiqueta | Item | Situação no código | Origem |
| --- | --- | --- | --- |
| PENDENTE | **Funil padrão com etapas EXEMPLO FICTÍCIO também no seed de produção.** O `semear-atendimento` cria o funil padrão em todo ambiente (só se não existe); as etapas levam o selo "Exemplo fictício" e o CEO pode aprovar, renomear ou trocar | Seed em todo ambiente; decidir se produção começa sem funil, com estas etapas ou com etapas aprovadas | Tarefa D (minor adiado ao fechamento) |
| PENDENTE | **Recriar o banco `crm_dev`.** Ele guarda o catálogo antigo com ids aleatórios (antes da correção do seed da Tarefa B), a migration `20261203193342` com checksum ajustado à mão e os dados do roteiro de teste. Recriar exige apagar o volume `crm_pg`: só com autorização | Os seeds resolvem conta e oferta por consulta, então nada quebra hoje | Tarefas B e G |
| RECOMENDADO | **"Primeiro contato" = conclusão da primeira tarefa do lead.** Base do KPI de tempo até o primeiro contato | Visão `painel.equipe` | Tarefa K |
| RECOMENDADO | **"Lead parado" = lead aberto sem próxima ação em dia** (sem tarefa aberta ou com a tarefa vencida) | Painel | Tarefa K |
| RECOMENDADO | **Redistribuir uma tarefa que já teve o prazo estourado avisa só o novo responsável** (`PrazoEstourado` com `gestorIds: []`); os gestores já foram avisados no primeiro estouro | `Distribuicao.redistribuir` | Tarefa H |
| PENDENTE (ação do usuário) | **Acrescentar ao `.env.example`** os nomes `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE` e `CRM_PUBLICO_JANELA_MS`, sem valores. O arquivo é bloqueado para agentes. Para o site (plan-007) enviar pelo proxy, a origem do site precisa estar em `CRM_ORIGENS_PUBLICAS` | O código usa os padrões de [11](11-ambiente-e-deploy.md) | Tarefa F |
| RECOMENDADO | Regra do catálogo: conta `INTERNA` só com jornadas `AFILIADO`/`EMPRESA`; conta de `PARCEIRO` só com `COMPRADOR_PARCEIRO` | Validação no domínio do `catalogo` | Tarefa B (spec §428, plano mestre) |
| PENDENTE | Botão `sm` com 32 px de altura, abaixo do alvo de 44 px (vários usos nas telas de configuração): área clicável de 44 px ou exceção de desktop registrada (ver seção 7) | Sem mudança | Tarefa I (`guardiao-da-marca`) |
| PENDENTE | Uso de dados pessoais reais nas telas (ficha, fila) exige aprovação humana e o aceite LGPD (seção 2) | Só dados EXEMPLO FICTÍCIO no `crm_dev` | Tarefa J (`guardiao-da-marca`) |

## 11. Dívida técnica da Fase 1 (para a revisão final do branch `fase-1-captura-fila`)

Pontos menores adiados pelas revisões das Tarefas A a K do plan-003. Nenhum bloqueia a Fase 1 por si; cada um deve ser corrigido na rodada única da revisão final, aceito ou movido para um plano. Todos são **PENDENTE** até essa revisão. Detalhes nos `task-*-review.md` e `task-*-rereview-*.md` de `.superpowers/sdd/plan-003-fase-1-captura-fila/`.

### Limites do ambiente de validação (não são defeitos do código; NÃO validado)

- **Tempo real no navegador:** o BrowserOS neo não abre nenhum WebSocket para `127.0.0.1` (a API na 3333, o Vite na 5280 e um ouvinte `nc` na 8765 receberam 0 bytes, enquanto o REST funciona). O servidor responde 101 ao upgrade feito do host e grava o aviso; no navegador, o sino mostra "Avisos em tempo real desligados" e lista o aviso depois de recarregar. **A chegada do aviso sem recarregar a página (critério 4.5 do plan-003) não foi validada em navegador real.** Precisa de outro navegador ou de um ambiente com host diferente de `127.0.0.1`.
- **Hover e toque reais da dica dos KPIs:** a camada do agente no BrowserOS neo intercepta o ponteiro (`elementFromPoint` devolve o overlay do agente). A lógica foi conferida com eventos de DOM e com testes de componente (jsdom), mas **o ponteiro real indo até a dica (WCAG 1.4.13) e o toque em tela sensível não foram validados**.
- **Perfis sem login:** o seletor de conta do gestor de parceiro (D7) e o 403 do atendente no painel só foram cobertos por testes; não há logins desses perfis no Clerk de desenvolvimento.
- **Token real do Clerk no WebSocket** (renovação a cada ~60 s contra a API de verdade): só com WebSocket simulado e relógio falso.

### Build

- **Pedaço principal do Vite acima de 800 kB** (aviso do build): 1.095 kB na Tarefa I, 1.123 kB na J, 1.131 kB na K (gzip ~326 kB). As telas novas já carregam sob demanda e o `recharts` fica no pedaço do `/painel` (451 kB). RECOMENDADO: dar um dono e dividir o pedaço principal (Clerk e React Query são candidatos) antes do deploy.

### Por tarefa

| Tarefa | Itens adiados |
| --- | --- |
| A (Docker) | Rede `mosaico-local` compartilhada com o Site-Mosaico; `prisma generate` como root no container; imagens com tags flutuantes (`node:24-alpine`, `postgres:17-alpine`); superfície do serviço `crm` (Vite exposto ao container inteiro). Itens levados à Tarefa E: o healthcheck do worker cobrir o pg-boss, container zumbi, log sem `code`, só o worker iniciar o pg-boss, `try/finally` e folga de tempo nos testes da fila |
| B (catálogo) | `salvarChave` sem trava/versão (atualização perdida pode apagar `ativadaEm`); landing sem conferir coerência campanha/chave/oferta e sem CHECK composto no banco; cobertura parcial de `so_ceo_altera_catalogo` e de `remover_com_dependentes`; CLI do seed engole o erro; seed da versão N pode reinserir itens removidos da anterior; checagem de rótulo lê só 200 chaves |
| C (filas) | `definirHorarioTrabalho` aceita usuário sem `leads.trabalhar` ou inativo; não há como limpar um horário (só desativar); destino opcional em `Filas.temResponsavelAtivo`; falta teste do prazo que termina exatamente no fim do intervalo; `AtivarChave` lê a chave sem trava (atualização perdida de `filaId`); `ChavesEmMemoria` ignora a jornada |
| D (funis) | Motivo em etapa não-PERDIDO ignorado em silêncio; índice de nome de etapa diferencia maiúsculas (o domínio não); `soQuemTrabalhaLeads` duplica `exigirAtender`; teste `funilDe` pouco legível; sem testes concorrentes mover × excluir/trocar categoria |
| E (distribuição) | Reserva inexistente + CEO achado gera `LeadNaReserva` sem `LeadAtribuido`; falta teste com dois CEOs no rodízio da reserva; `atorDe`/`requestIdDe`/`marcarRota` duplicados nas rotas; rota sem teste HTTP para `GESTOR_AFILIADOS`; dublê do teste reconhece a transação por `__marca` (frágil); TDD com RED só por mutação |
| F (porta pública) | Oráculo de contato por tempo/503 (novo vs reenvio); ~~hash SHA-256 de IP sem sal em `captacao.limite_envio`~~ (resolvido em 06/12/2026: HMAC com `CRM_LIMITE_SEGREDO` e limpeza periódica pelo worker); `uniquelocal` confia em todas as redes privadas (fixar a sub-rede do cloudflared na VPS, M2); o proxy do site precisa repassar `X-Forwarded-For` (critério do plan-007); dados pessoais duplicados no recibo; `servico`/`landingId` sem conferência no catálogo; ~~telefone com zero de tronco não normaliza~~ (resolvido em 06/12/2026); `whatsapp` aceita letras; `::a.b.c.d` e `::ffff:0:a.b.c.d` caem num balde só; `identidadeDoIp` sem teste unitário; replay idempotente consome balde |
| G (trabalho no lead) | Oráculo 404/403 em concluir para ator sem escopo; reabertura grava tarefa sem `salvarTratando` (500 em dado legado); ficha com N+1 e auditoria em transação separada; `OFFSET` até 1e6 e `count` separado (considerar cursor); linha do tempo corta itens acima de 1000 por fonte sem aviso; checksum da migration `20261203193342` ajustado à mão no `crm_dev`; índice único redundante com a PK |
| H (tempo real) | Vaga por IP liberada em `fechar()` antes de o fechamento terminar (~70 conexões efetivas em vez de 10); corrida desativação × autenticação em curso (até 30 s, até o batimento); ~~token sem `exp` nunca expira~~ (resolvido em 06/12/2026: recusado no adaptador e fechado no servidor do tempo real); mudança de perfil/carteira não fecha o socket (só ids, sem vazamento); composição do `atendimento` duplicada em `composicao.ts`; `tempoReal` referenciado antes do `const` em `server.ts`; lista e contagem de avisos fora de transação; RED provado por mutação depois. O `NOTIFY` não é durável: o `ressincronizar` cobre as lacunas |
| I (configuração) | ~~`PATCH /usuarios/:id/perfil` aceita `contas` sem conferir existência nem auditoria específica; `VerificadorDeContas` faz até 200 consultas em série~~ (resolvido em 06/12/2026: regra única `validarCarteira`, uma consulta `IN`, só contas de PARCEIRO, contas auditadas); erro de esquema pode bloquear o envio sem aviso visível ou cair no campo errado; regex de e-mail duplicada; ~~`window.confirm` nas exclusões~~ (resolvido em 06/12/2026, plano 004 C2: AlertDialog); seletores e nomes só da primeira página (50) mostram "—"; `key={i}` na grade de horário; não há `GET /filas/:id`; mock de `scrollIntoView` não restaurado em falha; erro da carteira compartilhado entre Adicionar e Remover; possível anúncio duplo do alerta em alguns leitores de tela |
| J (operação) | Link "possível mesmo contato" sem a jornada do outro registro (a ficha devolve só ids); `idsDosLeadsVisiveis` sem teste com banco (reusa `ondeVisivel`, sem vazamento); nomes e funis buscados um id por vez (`nomes-por-catalogo.ts`, `trabalho-no-lead.ts`); nome do teste de ping promete mais do que verifica; colunas da tabela recriadas a cada render; testes de componente escritos depois das telas (RED por mutação) |
| K (painel) | R6 garantido no SQL só por revisão e por um teste de texto; visões bloqueiam mudança de coluna nas tabelas de origem (exige `DROP VIEW` e recriar, documentado); teste do `crm` instável sob carga (simular o gráfico se voltar); estado do gesto da dica não é limpo sem clique (`pointercancel`/`blur`/`keydown`); a marca "ponteiro dentro" fica presa depois de um toque (contar só mouse); fora do escopo, anteriores: toque fora no iOS pode não fechar, posição fixa se descola na rolagem, hover de caneta, `mouseleave` fecha com foco; desempenho das visões com volume (tempo útil calculado por lead a cada leitura; considerar projeção materializada) |

## 12. Revisão final do branch `fase-1-captura-fila` (06/12/2026)

Fonte: `.superpowers/sdd/plan-003-fase-1-captura-fila/final-review.md` e `final-fix-report.md`. A rodada única de correções fechou I1 (M5), I2, I3, I4, m1, m2 e m8. O que segue **não foi corrigido** e continua pendente (etiqueta PENDENTE), com o momento indicado.

| Origem | Item | Quando |
| --- | --- | --- |
| Ação do usuário | Acrescentar `CRM_LIMITE_SEGREDO` (só o nome) ao `.env.example` (arquivo bloqueado para agentes). Em produção a API **não sobe** sem ele (32+ caracteres). Também seguem pendentes no `.env.example`: `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE`, `CRM_PUBLICO_JANELA_MS` | Antes da homologação |
| m3 / M2 | `CRM_TRUST_PROXY` aceita `uniquelocal` em produção: qualquer host da rede privada forja o `X-Forwarded-For` e escapa do limite por IP. Exigir CIDR explícito e recusar `uniquelocal`/`linklocal` em produção | Antes da homologação |
| m4 | Limites da porta pública (10 envios por IP em 10 min) baixos para tráfego móvel atrás de CGNAT; decidir o valor com o Turnstile ligado, medir e registrar em `docs/11` (SUPOSIÇÃO de volume) | Homologação |
| m5 | Oráculo parcial de contato existente: o reenvio é mais rápido e não falha por funil/fila ausente (INDISPONIVEL); igualar com o Turnstile real | Antes da produção |
| m6 | O aviso "há outros relacionados" revela, por um booleano, vínculo entre jornadas e parceiros ao gestor da conta A. Ocultar do lado do parceiro no portal | Jurídico / Fase 3 |
| m7 | O teste de arquitetura não cobre "um módulo não lê tabelas de outro" por acessores Prisma; mapear modelo → `@@schema` e procurar nos adaptadores | Próxima fase |
| m9 | WebSocket: a vaga por IP é liberada antes do fecho real (`closeTimeout` do `ws`, SUPOSIÇÃO de 30 s); decrementar só no evento `close` ou `terminate()` após prazo curto | Antes da homologação |
| Minors do ledger | `whatsapp` aceita letras (os dígitos são extraídos); reabertura de tarefa sem `salvarTratando` (500 em dado legado); corrida desativação × autenticação (até 30 s); mudança de perfil/carteira não fecha o socket; e os demais itens "PENDÊNCIA" da triagem do final-review, já listados na seção 11 | Conforme a seção 11 |
| Cache de e-mail do Clerk | O `IdentidadeClerk` lembra o e-mail verificado por 60 s em memória (por processo, no máximo 500 usuários) para quem ainda não tem convite não custar uma chamada ao Clerk por requisição. Uma troca de e-mail no Clerk leva até 60 s para valer no primeiro login. Aceito; reavaliar com o portal (Fase 3) | Fase 3 |
| Re-revisão final | A tela de usuários, ao salvar a carteira, descarta contas que não estão nas opções carregadas (primeira página de 50). Hoje só afeta as INTERNAS antigas, como pretendido; uma conta de PARCEIRO além da 50ª também seria removida. Carregar todas as contas de parceiro ou não descartar as desconhecidas | Antes de passar de 50 contas |
| Re-revisão final | Em produção, o worker e a CLI também exigem `CRM_LIMITE_SEGREDO`, embora só a API o use | Antes da homologação |
| Re-revisão final | O cursor do verificador de prazos é por instância e em memória; uma tarefa que vence atrás do cursor durante um acúmulo de 100+ só é vista na volta ao início | Homologação |
| Re-revisão final | Carteiras antigas com conta INTERNA gravadas antes da correção I4 não são limpas por migration (no `crm_dev` só o roteiro de teste) | Antes da homologação |
| Não validado | Os testes de integração rodaram contra o `db` do Compose; nenhum teste foi feito em navegador nesta rodada (as mudanças de tela são só o filtro da carteira, coberto por teste de componente) | — |

## 13. Fase 2 (plano 005): dívidas técnicas

| Item | Solução definitiva | Origem |
| --- | --- | --- |
| Situação da avaliação no atendimento lida por porta e restrições de ids em memória (Tarefa F, correção 1) | Projeção da situação no atendimento, alimentada por evento (`AfiliadoAprovado` e transições), sem lista de ids por consulta | plano 005, Tarefa F |
| Porta `SistemaComercial` chamada dentro da transação (Tarefa D, M1) e `?? []` em `liberacao.ts:68` que falha aberto (Tarefa D, M2, adiado: inalcançável hoje) | Na T7.4: confirmar a liberação, gravar o outbox e chamar o Sistema Comercial depois do commit, com retentativa; direcionamento vazio falha fechado. A porta dentro da transação é condição para a T7.4 (ver comentário em `dominio/sistema-comercial.ts`) | plano 005, Tarefa D, revisão final (M8) |
| "Aprovados para esta empresa" (Empresas › Afiliados) lista só a 1ª página (20 itens). Com mais aprovados, a tela mostra "Mostrando n de total aprovados", mas não deixa ver o restante | Paginação ("Mostrar mais") ou filtro, decidido com o uso real. **PENDENTE** | plano 005, Tarefa F; revisão final (M6, correção mínima) |
| Os NÃO validados do roteiro da Fase 2 (BrowserOS neo): console do navegador (sem acesso à ferramenta); foco voltando ao gatilho depois de Escape (o overlay do agente atrapalha); badge "Frente do lead" (contas de desenvolvimento sem `codigoFrente`); aviso em tempo real sem recarregar (WebSocket bloqueado em `127.0.0.1`); perfis gestor de afiliados, atendente e gestor de parceiro (sem login de teste); aviso de reenvio dedicado no bloco Avaliação (hoje só aparece na linha do tempo) | Rodar esses itens com logins de teste e com um host que aceite WebSocket. **PENDENTE** | plano 005, Tarefa H (roteiro H2) |
| Revisões formais não feitas: o subagente `revisor-seguranca` não rodou nas tarefas (A, C, D e F pediam), e o `guardiao-da-marca` não rodou em E, F e G. A revisão final (Opus) usou as duas lentes, mas não substitui a revisão formal | Rodar `revisor-seguranca` e `guardiao-da-marca` no branch antes do merge | plano 005, Tarefas A, C, D, E, F e G; revisão final |
| Telas (Minors do roteiro e da re-revisão): a tabela da Nota corta a coluna Pontos em 390 px (rola dentro da tabela); o botão Confirmar tem 36 px de altura (alvo de 44 px, ver §10); critério criado depois da abertura aparece como "Sem marcação" numa avaliação já decidida; o rótulo "Liberado em —." não é alcançado por teste e os testes de nome cobrem só o ramo "Você" | Ajuste no próximo ciclo de tela; registrado, não corrigido nesta fase | plano 005, Tarefa H (roteiro H2) e re-revisão escopada |
| Minors do backend da revisão final: `ConflitoDeUnicidade` em `publicarNovaVersao` não vira `CONFLITO` com motivo (hoje inalcançável sob o lock de regras); `traduzindoRegra` duplica `traduzindo`; fiação Prisma da porta de situação sem teste HTTP; asserção `total>=0` em `restricoes_de_70_mil_ids` é fraca; testes de tela do CRM sem fase vermelha; o removedor de comentários do teste `sem-cpf` não reconhece regex depois de `)` e não lê subpastas de contratos | Próximo ciclo; sem efeito de comportamento hoje. Triagem completa em `.superpowers/sdd/plan-005-fase-2-afiliados/final-review.md` | plano 005, Tarefas B, F, G e H1; revisão final |
| `proximaOrdem` (ordem de critério sem `ordem` informada) lê o máximo e grava em seguida, sem trava: duas criações simultâneas podem receber a mesma ordem (o desempate é por id, então nada quebra). Também: `prisma format` mostra 32 linhas de diferença que já existiam na `main`, e não foram aplicadas | Trava na criação, se a lista de critérios crescer; decidir sobre o `prisma format` em tarefa própria | rodada de correções da revisão final (ledger, H3) |
| Ambiente: o Docker Desktop perdeu a saída HTTPS por cerca de 50 min (de ~07:24 a ~08:15 de 07/12/2026). Com isso a API respondeu 503 (sem alcançar o Clerk), e o `docker compose restart api` não resolveu. A causa e a ação que devolveram a rede não estão registradas | Antes de validar em navegador, conferir `curl` no saúde e a saída HTTPS dos containers; documentar o passo de diagnóstico em `docs/11` | plano 005, Tarefa H (ambiente, H2) |

## 14. Fase 3 (plano 006): pendências e dívidas técnicas

Origem: relatório `docs/relatorios/fase-3.md` (§6 e §7), ledger `.superpowers/sdd/plan-006-fase-3-portal/progress.md` e revisão final. Nada aqui é decisão tomada sem o responsável.

| Item | Solução definitiva | Origem |
| --- | --- | --- |
| Instância de **produção** do Clerk para o portal (o app de desenvolvimento existe; §6) | Decisão do usuário e autorização expressa, no momento do deploy | plano 006, X1 |
| Cadastro só por convite no portal: o app de desenvolvimento está restrito e a tela não tem cadastro | Confirmar a mesma restrição na produção quando ela existir | plano 006, Tarefas F e X1 |
| Contas de teste sem senha: entram só por sessão de teste de uso único, criada pelo agente | Decidir se a instância de desenvolvimento terá senha para as contas de teste; hoje não há senha nenhuma | plano 006, Tarefa H |
| `/leads` no nível 1 mostra "Página não encontrada", e não "Sem permissão" (a API responde `403 SEM_PERMISSAO`) | Manter (não revela a rota) ou trocar um componente, se a regra mudar. Ruling da Tarefa H | plano 006, Tarefa H |
| Barra de abas a 390 px rola e corta o item "Avisos" | Ajustar a navegação do portal para o celular. Não bloqueia o uso | plano 006, Tarefa H (roteiro) |
| Copy `[PENDENTE]` no portal: contato da Mosaico (sem acesso e casca), acessos (Landings), rótulo de campo (detalhe do lead), texto explicando ao parceiro o efeito da entrega; assunto dos modelos de aviso | A Mosaico define os textos; `guardiao-da-marca` revisa antes do deploy | plano 006, Tarefas D, E, F, G e H |
| Termos de tela ainda sem revisão (Entradas e Ganhos ao lado de leads e Vendas; origem "Sistema comercial"; título e botão "Mover etapa" repetidos; "Registrar venda" sem confirmação) | Revisão da marca e ajuste de copy | plano 006, Tarefa G (minors) |
| `guardiao-da-marca` rodou nas telas finais e nos modelos em 07/12/2026: AJUSTAR, sem bloqueio de copy, logo ou visual; bloqueia só a publicação até o jurídico (LGPD abaixo) e os `[PENDENTE]`. O `revisor-seguranca` dedicado não rodou: a revisão final do branch (Opus) cobriu isolamento, sessão, CORS e dado pessoal | Rodar o `revisor-seguranca` antes do deploy, junto com a revisão de produção | plano 006, Tarefa H |
| LGPD: compartilhar nome, telefone e e-mail com o parceiro (níveis 2 e 3). Base legal, aceite e texto de privacidade | Jurídico, antes do portal em produção (§2) | spec §3 e §11 |
| E-mail: adaptador Resend escrito e desligado; provedor padrão falso; modelos `[PENDENTE]` | Resend com domínio verificado, modelos revisados pela marca e autorização expressa para ligar | plano 006, Tarefa D |
| Migration `20261207133433_atendimento_entrega` foi editada depois de aplicada no `crm_dev` (faltava um `CHECK`) | Não editar migration aplicada. Antes de qualquer ambiente com dado real, conferir o checksum e criar migration nova se preciso. Só dev local | plano 006, ledger (ruling) |
| Cache de e-mail do Clerk (§12, até 60 s) | Aceito na Fase 1 e reavaliado com o portal: a reavaliação não foi registrada no ledger. Revisitar na produção | §12 (m6 e cache) |
| Skill `shadcn` não carregou por EACCES em `~/.npm`; o `SKILL.md` foi lido direto | Corrigir a permissão de `~/.npm` (ação do usuário) | plano 006, Tarefa E |
| `.env.example` aparece modificado no working tree, sem commit | Responsável confere o diff antes do merge. Não foi editado por esta tarefa | relatório H, revisão final |
| Redact do pino com profundidade 1 (adiado) | Logs hoje só levam ids. Antes de qualquer log com objeto aninhado, ampliar o redact | ledger (ruling) |
| `registrar-venda`: o comentário sobre conflito depende de o chamador não consultar a transação depois do conflito | Rede de segurança: revisar quando a porta de venda crescer (ex.: Fase 7) | ledger, revisão final |
| CLI `semear-demo-portal`: busca de lead por e-mail; `CHAVE_INATIVA_EXISTENTE` sem doc de operação; teste de idempotência com conta sem filtro EXEMPLO | Próximo ciclo; efeitos colaterais já descritos em `docs/relatorios/fase-3.md` §5 | ledger, Tarefa H1 |
| Portal: filtro de nicho sem controle na tela (o portal não lista nichos ao parceiro) | Decidir o contrato de nichos com o parceiro | plano 006, Tarefa G |
| CRM: botão Bloquear sem estado de carregamento; erro de correção de etapa sem `aria-describedby`; estado local pode vazar ao trocar de conta | Ajuste de tela no próximo ciclo | plano 006, Tarefa E (minors) |
| Bundle inicial do portal de 663 kB (193 kB em gzip). O gráfico já é lazy | Dividir o restante por rota, se o tamanho crescer | plano 006, Tarefa G |
