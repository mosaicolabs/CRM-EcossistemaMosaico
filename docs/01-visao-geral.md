# 01 — Visão geral

O que é o CRM Operação Mosaico, para quem ele existe, o que faz e o que fica fora. A fonte completa é o [spec](spec.md); este documento resume para quem chega agora.

## O que é

O **CRM Operação Mosaico** é o lugar onde a Mosaico recebe, distribui, atende e mede todos os leads das suas frentes de captação, num **PostgreSQL único** (DEFINIDO). Cada lead tem dono, prazo e próximo passo, e o atendimento, inclusive pelo WhatsApp, acontece dentro do sistema.

| Item | Valor |
| --- | --- |
| Tipo | **WEB**: CRM interno, portal do parceiro e publicador de landings, sobre uma API própria e um executor de tarefas em segundo plano |
| Stack | Planejada no [ADR-001](adr-001-stack.md) (proposto): React + Vite + Tailwind + shadcn/ui · Express + Prisma · PostgreSQL · Clerk · Cloudflare · Resend · Z-API. Ver [02](02-stack.md) |
| Arquitetura | Monólito modular com Arquitetura Limpa (DEFINIDO). Ver [03](03-arquitetura.md) |
| Estado | **Planejado.** Nenhum código, nada instalado, nada publicado |
| Ambiente | Nenhum ainda. Dev local, homologação e produção estão descritos em [11](11-ambiente-e-deploy.md) |
| Fontes de verdade | [spec.md](spec.md) → [ADR-001](adr-001-stack.md) → `../plans/plan-001-plano-mestre.md` → regras do workspace (`../../CLAUDE.md`, `../../docs/`) |

A Mosaico é uma **empresa de vendas** (OFICIAL). Missão: "Gerar vendas. Da prospecção ao fechamento, assumindo a execução ou a gestão comercial conforme a necessidade de cada operação." Contexto de marca em `../../docs/MARCA.md`.

## Por que existe

A Mosaico vai operar várias frentes de captação ao mesmo tempo, com tráfego pago e medição (spec §1):

- o site da Renda Mosaico (afiliados);
- a landing de serviços `/para-empresas`;
- as landings que a Mosaico cria para os parceiros do portfólio, por nicho;
- os leads do **ECOA** (programa de anúncios da Rádio 88);
- os formulários nativos do Meta (Lead Ads).

Hoje não existe um lugar que receba esses leads, distribua o atendimento, registre o resultado e mostre a operação inteira.

## Quem usa

| Público | O que faz no sistema |
| --- | --- |
| **CEO / gestor geral** | Vê e configura tudo; recebe a fila de reserva; acompanha o painel |
| **Gestor por parceiro** | Cuida dos leads, das métricas e do portal das contas da carteira dele |
| **Gestor de afiliados** | Avalia, aprova, direciona e libera afiliados; atende a central |
| **Atendente / SDR** | Trabalha os leads e as conversas atribuídos a ele ou às filas dele |
| **Parceiro do portfólio** | Entra no portal (um login por empresa) e vê o que o nível de acesso dele permite |

O público que preenche os formulários (afiliados, empresas, compradores) não entra no CRM: só envia dados pela porta pública de leads.

## Jornadas (nunca misturar)

Regra 4 do workspace. Neste produto, "não misturar no banco" quer dizer **entidades separadas no mesmo banco**, nunca tabelas ou registros fundidos (DEFINIDO, 02/12/2026).

| Jornada | Entra por | O que é | Vira |
| --- | --- | --- | --- |
| **`AFILIADO`** | Formulário da Renda Mosaico (com o sinal opcional `interesse`, o lead "morno"); WhatsApp | Pessoa que quer vender os produtos do portfólio | Afiliado avaliado → aprovado e direcionado às frentes → usuário do Sistema Comercial |
| **`EMPRESA`** | Formulário `/para-empresas` (com o serviço que motivou o contato); WhatsApp | Empresa interessada num dos cinco serviços da Mosaico | Negócio → proposta → contrato, tudo no CRM → venda em "Serviços Mosaico". Cadastro separado do parceiro do portfólio |
| **`COMPRADOR_PARCEIRO`** | Landings dos parceiros, Lead Ads, ECOA | Interessado no produto ou serviço de um parceiro | Lead qualificado pela Mosaico → entregue ao parceiro → venda marcada no portal ou pela Mosaico |

- **Duplicados (DEFINIDO):** reenvio na mesma jornada e na mesma conta/oferta vira histórico do mesmo lead. Entre jornadas, os registros ficam separados, só com o aviso "possível mesmo contato". Nunca há fusão automática.
- **Atribuição (DEFINIDO):** todo lead guarda a origem, as UTMs e os identificadores de clique (`fbclid`, `gclid`).
- **Ativo × Passivo:** o CRM registra qual serviço motivou o contato de uma empresa. O selo Ativo/Passivo é interno e nunca aparece no portal.

## O que o CRM faz (planejado, por fase)

| Fase | Entrega |
| --- | --- |
| 0. Fundação | Esqueleto modular, kernel, outbox, acesso interno, auditoria, design system e casca do CRM |
| 1. Captura + fila (primeira entrega, DEFINIDO) | Porta pública de leads, catálogo mínimo, filas com rodízio e carteira, funil, próxima ação, prazos e alertas, painel inicial, site enviando ao CRM em homologação |
| 2. Afiliados | Ficha, checklist, nota explicável, entrevista, decisão, direcionamento, liberação manual no Sistema Comercial |
| 3. Portal do parceiro | Contas de portal (Clerk), três níveis de acesso, venda marcada no portal, avisos por e-mail |
| 4. WhatsApp | Z-API com um número, inbox no estilo WhatsApp Web, bot de triagem e de IA com base aprovada |
| 5. Landings e ECOA | Mini CMS com versões, publicador por subdomínio, medição por landing, entrada do ECOA |
| 6. Marketing | Conexões Meta, Lead Ads, orgânico, custo até a venda |
| 7. Vendas e comissões | Propostas e contratos de serviços, regras de comissão versionadas, integração com o Sistema Comercial |

Detalhe de cada tarefa e dos testes de aceitação em `../plans/plan-001-plano-mestre.md`. Uma fase está pronta quando funciona em **local/homologação com dados de teste**; ir para produção é um passo separado (spec §10, item 6).

## O que o CRM NÃO faz

Fora desta versão (DEFINIDO, spec §2):

- importar bases antigas (planilhas, Repositório de Leads, interessados antigos);
- mandar lead de parceiro para afiliado trabalhar;
- **disparo em massa pelo WhatsApp: nunca**;
- devolver vendas ao Meta (API de Conversões);
- pagar comissões, conciliar banco ou emitir nota fiscal;
- substituir o Sistema Comercial Mosaico;
- ser o construtor visual completo das landings (o CMS é "mini");
- agenda/calendário e modo escuro (ficam para depois).

E o que tornaria o produto um fracasso mesmo funcionando (anti-objetivos, spec §2):

- jornadas misturadas numa lista única de "contatos", ou métricas de uma jornada contaminando outra;
- um parceiro vendo dado de outro, ou mais do que o nível liberado;
- contar como venda o que não é venda (clique, cadastro, proposta enviada);
- número no painel sem origem rastreável;
- lead sem dono ou sem prazo;
- bot inventando preço, comissão, prazo ou promessa;
- quebrar o que está em produção no Sistema Comercial.

## Relação com o Site Mosaico

- O **Site Mosaico** (`../../Site-Mosaico/`) é o site da Renda Mosaico, com a landing `/para-empresas` no mesmo domínio.
- O site **não tem banco** (DEFINIDO, 02/12/2026). Os formulários da Renda Mosaico e de `/para-empresas` enviam ao CRM, pela porta pública de leads.
- O contrato de entrada já existe em `../../Site-Mosaico/apps/web/src/features/intake/schema.ts`, incluindo o sinal `interesse`. Ele passa a ser revalidado no servidor do CRM.
- A ligação real é a **Tarefa 1.10**: mexe no Site-Mosaico, então segue as regras dele (plano próprio em `../../Site-Mosaico/plans/`, testes do site, BrowserOS neo e revisão de segurança). Produção fica fora dessa tarefa.
- O conteúdo do site continua no código do site. O mini CMS do CRM só gere as landings servidas pelo publicador (spec §10, item 4).

## Relação com o Sistema Comercial Mosaico

- O **Sistema Comercial Mosaico** (`../../../Sistema-Propostas-kanban/`) é a ferramenta de venda dos **afiliados já captados**: propostas, Kanban, contratos. Ele está em produção e continua à parte.
- **Não é este CRM.** Os dois não compartilham código nem banco. Nunca conectar ao banco dele nem usar credenciais dele.
- **Liberação de afiliado:** manual na Fase 2 (o CRM marca "aprovado, aguardando liberação" e o admin confirma depois de criar o usuário lá); automática na Fase 7, por integração.
- **Vendas de afiliados:** propostas e contratos fechados no Sistema Comercial chegam ao CRM na Fase 7. O contrato de dados está **PENDENTE**; até lá, o gestor registra a venda manualmente.
- Qualquer mudança no Sistema Comercial exige plano próprio no projeto dele e autorização.

## Documentos relacionados

- [spec.md](spec.md): o quê e o porquê, por módulo.
- [pendencias.md](pendencias.md): o que depende de decisão de outra pessoa.
- `../progress.md`: histórico real do que foi feito e validado.
