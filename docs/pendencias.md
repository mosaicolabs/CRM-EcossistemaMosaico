# Pendências — CRM Operação Mosaico

Decisões abertas que dependem de outra pessoa. Fontes: [spec §11](spec.md) (e as marcas PENDENTE ao longo do spec), [ADR-001 §5](adr-001-stack.md) e o plano mestre. Nada aqui foi decidido pela documentação: cada item aguarda o responsável indicado (por papel). Ao resolver, registre a data, a decisão e a fonte, e mova o resultado para o documento da área.

Levantado em 02/12/2026. Atualizado em 03/12/2026, no fechamento da Fase 0 (seções 7 a 9 e itens marcados como resolvidos).

## 1. Usuário (responsável pelo produto)

| Item | Bloqueia | Origem |
| --- | --- | --- |
| ~~Aprovar o ADR-001 (stack)~~ **Resolvido em 02/12/2026** ("Aprovo o ADR") | — | ADR, plano mestre T0.1 |
| Revisão final do branch `fase-0-fundacao` e decisão de fazer o merge na `main` local | Fase 1 | plan-002 |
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
| Horários de atendimento por fila e horário de trabalho dos atendentes | Ativar filas (T1.2) | Spec §6.4, §11 |
| Prazo de primeiro contato por fila (sem padrão inventado: a fila não ativa sem ele) | Ativar filas (T1.2) | Spec §11, plano T1.2 |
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
| Biblioteca exata da fila sobre o PostgreSQL: a porta `FilaDeTarefas` existe; o adaptador (pg-boss) entra com o primeiro consumidor | Fase 1 | ADR §1, plan-002 |
| Hostname da API; nomes finais dos prefixos de rota; limites de corpo e paginação | Plano da Fase 0/1 | [09](09-contratos-api-e-seguranca.md) |
| Gerar ou não OpenAPI a partir dos schemas Zod (não decidido na Fase 0) | Fase 1 | [09](09-contratos-api-e-seguranca.md) |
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
| M5 | Primeiro login sem convite toma a trava de administração a cada requisição | Fase 1 |
| M6 | CSP do build nunca rodou num navegador (`vite build && vite preview` + login no BrowserOS neo) | Portão antes do deploy |
| M8 (resto) | Painel ou consulta dos eventos do outbox em `FALHOU` (o log já existe) | Fase 1 |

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
