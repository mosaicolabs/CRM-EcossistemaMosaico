# Pendências — CRM Operação Mosaico

Decisões abertas que dependem de outra pessoa. Fontes: [spec §11](spec.md) (e as marcas PENDENTE ao longo do spec), [ADR-001 §5](adr-001-stack.md) e o plano mestre. Nada aqui foi decidido pela documentação: cada item aguarda o responsável indicado (por papel). Ao resolver, registre a data, a decisão e a fonte, e mova o resultado para o documento da área.

Levantado em 02/12/2026.

## 1. Usuário (responsável pelo produto)

| Item | Bloqueia | Origem |
| --- | --- | --- |
| **Aprovar o ADR-001** (stack). Nada de código antes disso | Toda a Fase 0 (gate da T0.1) | ADR, plano mestre T0.1 |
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
| Suporte do Prisma a vários schemas PostgreSQL; senão, schema único com prefixo por módulo | T0.2 | ADR §2 |
| Comandos (instalar, rodar, testar, build), nome do projeto Docker e portas | T0.2 | — |
| Local do kernel e como o worker compartilha os módulos com a API | T0.2 | ADR §2 |
| Catálogo final de códigos de erro e formato do corpo de erro | T0.3 | Plano mestre |
| Biblioteca exata da fila sobre o PostgreSQL (o ADR cita pg-boss como exemplo) | T0.3 | ADR §1 |
| Hostname da API; nomes finais dos prefixos de rota; limites de corpo e paginação | Plano da Fase 0/1 | [09](09-contratos-api-e-seguranca.md) |
| Gerar ou não OpenAPI a partir dos schemas Zod | T0.2 | [09](09-contratos-api-e-seguranca.md) |
| Testing Library nos testes de componente | T0.5 | [10](10-testes-e-qualidade.md) |
| Como o Clerk atende "um login por empresa" num espaço separado do CRM interno | Fase 3 | ADR §1, §4 |
| Modelo de IA do bot e forma de indexar os documentos | Fase 4 | ADR §1, spec §9 |
| Fonte da contagem de acessos das landings (contador próprio agregado ou API de analytics) | T5.3 | Plano T5.3 |
| Onde o HTML da landing é gerado (API depois do commit ou worker) | Fase 5 | [03](03-arquitetura.md) |

## 6. Contas e recursos externos (usuário autoriza; ações externas)

Cada um só com autorização expressa, no momento da fase que precisar dele (ADR §5):

- [ ] repositório privado na organização mosaicolabs;
- [ ] projetos e branches no Neon (homologação e produção);
- [ ] aplicação no Clerk;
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
