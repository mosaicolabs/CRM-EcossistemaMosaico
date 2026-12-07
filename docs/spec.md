# CRM Operação Mosaico — Design (PRD de produto)

- **Data:** 02/12/2026
- **Status:** aprovado pelo usuário em 02/12/2026 (`aprovado`)
- **Origem:** brainstorm com o usuário em 02/12/2026 (7 rodadas de perguntas). Etiquetas conforme `../../docs/GOVERNANCA.md`: **DEFINIDO** = decisão expressa do usuário; **RECOMENDADO** = proposta do agente, pode mudar; **PENDENTE** = depende de confirmação.
- **Escopo deste documento:** o **quê** e o **porquê**, com a forma da arquitetura. **Não fixa tecnologia** (linguagem, ORM, hospedagem, bibliotecas). A stack será decidida depois, partindo da do `../../Site-Mosaico/` (DEFINIDO). As únicas peças já nomeadas pelo usuário são: **PostgreSQL**, **Clerk** (login do portal), **Z-API** (WhatsApp), **Cloudflare** (domínios), **Work Sans** e **Phosphor Icons duotone** (substituídos no CRM por Geist e Lucide em 06/12/2026; ver ADR-001).

---

## 1. Intenção e porquê

A Mosaico vai operar várias frentes de captação ao mesmo tempo:
- o site da Renda Mosaico (afiliados);
- a landing de serviços `/para-empresas`;
- as landing pages que cria para os parceiros do portfólio, por nicho (ex.: Canella & Santos → contabilidade para dentistas);
- os leads do **ECOA** (programa de anúncios da Rádio 88);
- os formulários nativos do Meta.

Tudo isso com tráfego pago e medição.

Hoje não existe um lugar que receba esses leads, distribua o atendimento, registre o resultado e mostre a operação inteira. O **CRM Operação Mosaico** é esse lugar:

- **Para a Mosaico:** nenhum lead se perde. Cada lead tem dono, prazo e próximo passo, e o atendimento (inclusive pelo WhatsApp) acontece dentro do sistema.
- **Para o CEO/gestor:** uma visão comercial completa com funil, equipe, dinheiro e marketing, por jornada, parceiro, nicho e campanha.
- **Para os parceiros clientes (ex.: Canella & Santos):** um portal para ver acessos, leads, conversões e vendas das landings que a Mosaico opera para eles. O portal é a prova de valor do serviço de captação.

## 2. Objetivos, não-objetivos e anti-objetivos

### Objetivos (DEFINIDO)

1. **Um banco PostgreSQL único** que receba todos os leads de ponta a ponta. As jornadas ficam em **entidades e regras de negócio distintas**.
2. **Fila de atendimento** com rodízio, carteiras por parceiro, prazos, alertas e tarefas.
3. **Avaliação e liberação de afiliados**, que depois recebem acesso ao Sistema Comercial Mosaico.
4. **Atendimento por WhatsApp** dentro do CRM (Z-API, um número), com bot de triagem e de IA, e interface no estilo WhatsApp Web.
5. **Portal do cliente** com login pelo Clerk e acesso liberado pelo admin do CRM.
6. **Catálogo de landings e mini CMS** no CRM. As landings são publicadas à parte, em subdomínios.
7. **Métricas de marketing:** Meta Ads, orgânico, Lead Ads, acessos das landings e atribuição até a venda.
8. **Vendas e comissões por regra.** Vendas vindas do portal (empresas) e do Sistema Comercial (afiliados).
9. **Painel do CEO** com tudo que um gestor comercial precisa.

### Não-objetivos (fora desta versão; DEFINIDO)

- Importar bases antigas: planilhas, Repositório de Leads, interessados antigos. Fica previsto para depois.
- Mandar lead de parceiro para afiliado trabalhar.
- Disparo em massa pelo WhatsApp. **Nunca** faz parte do CRM.
- Devolver as vendas ao Meta (API de Conversões). Fica para depois.
- Pagamento efetivo de comissões, conciliação bancária ou emissão fiscal.
- Substituir o **Sistema Comercial Mosaico** (`../../../Sistema-Propostas-kanban/`). Ele é a ferramenta de venda dos afiliados já captados e continua à parte.
- Ser o construtor visual completo das landings. O CMS é "mini" (ver §8).

### Anti-objetivos (o que tornaria isto um fracasso, mesmo funcionando)

- **Misturar jornadas:**
  - afiliado, empresa interessada em serviço e comprador de parceiro virarem uma lista única de "contatos";
  - métricas de uma jornada contaminarem outra;
  - registros de jornadas diferentes fundidos porque têm o mesmo telefone.
- Um parceiro ver dado de outro parceiro, ou ver mais do que o nível de acesso liberado.
- **Contar como venda o que não é venda:** clique, cadastro ou proposta enviada não é venda. Venda é registrada por quem tem autoridade (§9).
- Números no painel sem origem rastreável.
- Lead que entra e fica sem dono ou sem prazo.
- Bot de IA respondendo fora da base aprovada: inventando preço, comissão, prazo ou promessa.
- Quebrar o que está em produção no Sistema Comercial.

## 3. Restrições

- **Marca e governança** (`CLAUDE.md` do workspace, `../../docs/MARCA.md`, `../../docs/GOVERNANCA.md`):
  - nada de preço, comissão, prazo, case ou número inventado;
  - textos voltados ao público (portal, bot, e-mails, WhatsApp) passam pela identidade verbal;
  - o bot não promete renda nem resultado.
- **Jornadas separadas** (regra 4 do workspace). Neste produto, "não misturar no banco" quer dizer **entidades separadas no mesmo banco**, nunca tabelas ou registros fundidos (DEFINIDO 02/12/2026).
- **Ativo ≠ disponível:** o CRM registra qual serviço motivou o contato de uma empresa. O selo Ativo/Passivo é interno e nunca aparece no portal.
- **Dados pessoais / LGPD:** o portal mostra dado pessoal de lead a um terceiro (o parceiro), e o bot de IA processa conversas. Base legal, texto de aceite nas landings, retenção e compartilhamento com o parceiro estão **PENDENTE (jurídico)**. Ver `../../Site-Mosaico/docs/juridico-perguntas-para-advogado.md`. A captação real só liga com o texto aprovado e versionado.
- **Ações externas:** publicar, criar recursos em nuvem, configurar DNS/Cloudflare, Meta, Z-API ou Clerk de produção só com autorização expressa na conversa.
- **Site:** o site **não tem banco**. Os formulários da Renda Mosaico e de `/para-empresas` enviam ao CRM (DEFINIDO 02/12/2026; registrado em `../../Site-Mosaico/docs/backend-planejado.md`). O contrato de entrada já existe em `../../Site-Mosaico/apps/web/src/features/intake/schema.ts`, incluindo o sinal `interesse` (lead "morno").

## 4. Abordagens consideradas

| Abordagem | O que é | Trade-off |
| --- | --- | --- |
| **A. Monólito modular com Arquitetura Limpa** (escolhida, DEFINIDO) | Uma API com módulos isolados por contexto de negócio, um schema por módulo no mesmo PostgreSQL, eventos internos entre módulos, um executor de tarefas em segundo plano e três frentes (CRM interno, Portal, publicador de landings) | Um deploy, simples de operar com equipe pequena. Mantém o banco único. Exige disciplina para que um módulo não leia as tabelas de outro. Pode virar serviços depois, se um módulo pedir |
| B. Serviços separados por contexto | Inbox/bot, métricas, leads, portal etc. como serviços independentes | Escala por peça, mas multiplica deploy, monitoramento e custo, e quebra a ideia de banco único. Descartada |
| C. Híbrido com inbox pronto (estilo Chatwoot) | Inbox de código aberto para WhatsApp + CRM próprio | Inbox mais rápido, mas dois sistemas e dois bancos, e os filtros do CRM no inbox ficam limitados. Contraria o "igual WhatsApp Web com filtros do CRM". Descartada |

**Arquitetura Limpa (DEFINIDO):**
- as dependências apontam para dentro;
- o domínio não conhece banco, HTTP, Clerk, Z-API nem Meta;
- cada integração externa é um adaptador atrás de uma porta (interface);
- casos de uso testáveis com repositórios em memória.

## 5. Visão da arquitetura (forma, sem tecnologia)

```text
Frentes
  CRM interno ........ equipe Mosaico (CEO, gestores, atendentes)
  Portal do cliente .. parceiros (login Clerk, liberado pelo admin)
  Publicador de landings ... *.mosaicovende.com.br (lê o conteúdo publicado no CRM)
  Site Mosaico ....... só envia formulários (sem banco)

API (monólito modular, Arquitetura Limpa)
  Módulos: Acesso · Captação · Atendimento · Afiliados · Parceiros & Portal
           Catálogo & Landings · Marketing & Métricas · Vendas & Comissões
           Notificações · Painel (leitura)
  Porta pública de entrada de leads (site, landings, ECOA, Lead Ads)
  Webhooks assinados (Z-API, Meta, Clerk, Sistema Comercial)

Executor de tarefas (segundo plano)
  sincronização Meta · mensagens Z-API · bot/IA · alertas de prazo · notificações · outbox

PostgreSQL único, um schema por módulo + auditoria + outbox
```

### 5.1 Módulos (contextos delimitados)

| Módulo | Responsabilidade | Dono dos dados |
| --- | --- | --- |
| **Acesso** | Usuários internos e perfis; contas do portal; liberação e bloqueio; auditoria de acesso | usuários, perfis, contas de portal, permissões |
| **Captação** | Receber leads de qualquer origem, validar, deduplicar dentro da jornada, registrar atribuição e criar o lead na jornada certa | recibos de entrada, origens, atribuição |
| **Atendimento** | Filas, distribuição (rodízio e carteira), funil, tarefas, histórico, prazos e alertas; inbox WhatsApp; bot | leads de atendimento, etapas, tarefas, conversas, mensagens |
| **Afiliados** | Ficha do afiliado, avaliação (checklist, nota, entrevista), aprovação/recusa, direcionamento às frentes, liberação no Sistema Comercial | afiliados, avaliações, direcionamentos |
| **Parceiros & Portal** | Parceiros do portfólio, níveis de acesso do portal, o que cada parceiro vê, venda marcada no portal | parceiros, configuração de portal |
| **Catálogo & Landings** | Parceiro → oferta → campanha → nicho → landing; chave de formulário; UTMs; conteúdo do mini CMS; publicação versionada; tags de medição por landing | catálogo, conteúdo, versões publicadas |
| **Marketing & Métricas** | Contas Meta (Mosaico e parceiros), gasto, resultados, orgânico, Lead Ads, acessos das landings | métricas importadas, conexões |
| **Vendas & Comissões** | Vendas (do portal e do Sistema Comercial), valores, regras de comissão por parceiro/oferta, comissões calculadas | vendas, regras, comissões |
| **Notificações** | Avisos no CRM, no portal, por e-mail e WhatsApp, com modelos aprovados | modelos, envios |
| **Painel** | Leitura consolidada para CEO, gestores e portal (projeções/visões, sem regra de negócio própria) | visões de leitura |

**Regras entre módulos (RECOMENDADO):**
- um módulo só acessa dados de outro pela interface pública dele (caso de uso ou consulta) ou por evento;
- nunca por consulta direta às tabelas alheias;
- o Painel é a exceção controlada: lê visões preparadas para leitura.

### 5.2 As jornadas no banco único

| Jornada | Entra por | O que é | Vira |
| --- | --- | --- | --- |
| **Afiliado** | Formulário da Renda Mosaico (com o sinal `interesse` opcional); WhatsApp | Pessoa que quer vender os produtos do portfólio | Afiliado avaliado → aprovado e direcionado → usuário do Sistema Comercial |
| **Empresa (serviços Mosaico)** | Formulário `/para-empresas` (com o serviço que motivou); WhatsApp | Empresa interessada em Diagnóstico, Geração de leads, Consultoria, Operação ou Palestras | Negócio de serviço → **proposta → contrato, tudo no CRM** → cliente de serviço. A venda conta no painel como "Serviços Mosaico" (DEFINIDO). **Cadastro separado** do parceiro do portfólio, sem conversão automática entre os dois (DEFINIDO) |
| **Comprador de parceiro** | Landings dos parceiros, Lead Ads, ECOA (API: empresas interessadas em anunciar na Rádio 88, que é o parceiro; DEFINIDO) | Interessado no produto/serviço de um parceiro (ex.: dentista querendo contabilidade) | Lead do parceiro → venda marcada pelo parceiro no portal ou pela Mosaico |

- **Duplicados (DEFINIDO):** um reenvio na **mesma jornada e mesmo parceiro/oferta** vira histórico do mesmo lead, e não um lead novo. Entre jornadas os registros ficam separados, só com um aviso "possível mesmo contato" para quem atende. Nunca há fusão automática.
- **Atribuição (DEFINIDO):** todo lead guarda a origem (site, landing, nicho, campanha, Lead Ads, ECOA), as UTMs e os identificadores de clique (fbclid, gclid). É o que permite custo por lead e por venda.

## 6. Comportamento por módulo

### 6.1 Acesso e perfis (DEFINIDO)

**Perfis internos:**
- **CEO/Gestor geral:** vê e configura tudo.
- **Gestor por parceiro:** vê os leads, as métricas e o portal das carteiras dele.
- **Gestor de afiliados:** avalia, aprova e direciona afiliados e atende a central.
- **Atendente/SDR:** trabalha os leads e as conversas atribuídos a ele ou às filas dele.

**Portal:**
- **um login por empresa parceira**;
- o login é gerenciado pelo Clerk, e **o admin do CRM libera ou bloqueia o acesso**;
- o papel e o escopo vêm sempre do CRM, nunca do Clerk nem do navegador.

**Auditoria:** quem viu, alterou, liberou ou exportou o quê, sem dados pessoais nos logs técnicos.

RECOMENDADO: quem entra no CRM interno também se autentica por um provedor de identidade. Se é o mesmo do portal fica para a decisão de stack, mas portal e CRM interno são **espaços separados**: uma conta de portal nunca acessa o CRM interno.

### 6.2 Captação

**Uma porta pública de entrada.** Cada formulário (site, landing, nicho) se identifica por uma **chave de formulário** emitida pelo catálogo. A chave diz a jornada, o parceiro, a oferta, a campanha e o nicho. ECOA e Lead Ads entram por adaptadores próprios.

**Regras da entrada:**
- validação no servidor;
- proteção anti-robô;
- limite de envio;
- idempotência: reenvio igual não duplica, mesma chave com outro conteúdo gera conflito;
- resposta de sucesso só depois de gravar;
- nunca revela se um contato já existe;
- nenhum endpoint público lista leads.

**Ao gravar, na mesma transação:**
- o lead na jornada certa;
- a atribuição;
- o responsável inicial pela regra de distribuição;
- a próxima ação com prazo;
- o histórico;
- o evento para notificações.

**Bloqueio:** sem responsável ativo configurado para a fila, a captação daquela chave fica bloqueada (herdado de `backend-planejado.md`).

### 6.3 Atendimento: filas, funil e tarefas

**Distribuição (DEFINIDO):**
- **rodízio automático** entre os atendentes disponíveis da fila;
- **carteira por parceiro/jornada**: cada atendente cuida de parceiros ou jornadas definidos;
- **prazo e alerta**: lead sem primeiro contato dentro do prazo configurado gera alerta e pode ser redistribuído.

**Funil (DEFINIDO):**
- existe um **funil padrão**, editável pelo admin;
- cada **parceiro/campanha pode ter o seu**.

RECOMENDADO: toda etapa, padrão ou personalizada, pertence a uma **categoria-base** fixa (Novo, Em andamento, Ganho, Perdido). Assim o painel compara parceiros mesmo com funis diferentes. Perder exige motivo.

**Tarefas (DEFINIDO):**
- cada lead aberto tem uma **próxima ação obrigatória com data**;
- cada atendente tem a lista "minhas tarefas de hoje";
- não há agenda/calendário nesta versão.

**Dono do lead de comprador de parceiro (DEFINIDO): a Mosaico qualifica e depois entrega.**
- o SDR da Mosaico faz o primeiro contato e qualifica (com fila, prazo e próxima ação como qualquer lead);
- a ação **"entregar ao parceiro"** registra a entrega e o aviso;
- daí em diante, no **nível 3** do portal, só o parceiro move as etapas. A Mosaico acompanha e não altera, exceto o gestor corrigindo com motivo auditado;
- nos **níveis 1 e 2** (o parceiro não edita), a Mosaico registra o andamento depois de confirmar com o parceiro.

Decisão do construtor: depois da entrega, o responsável Mosaico mantém uma **tarefa de acompanhamento** com data (cobrar retorno do parceiro), e não a próxima ação comercial.

**Histórico:** linha do tempo única por lead, com mudanças de etapa, mensagens, notas, tarefas, transferências e reenvios.

### 6.4 Atendimento: WhatsApp e bot

**Canal (DEFINIDO):**
- **Z-API**, com **um número só** da Mosaico;
- **vários atendentes** no mesmo número;
- **sem disparo em massa**.

**Inbox no estilo WhatsApp Web (DEFINIDO):**
- lista de conversas à esquerda, conversa ao centro e **ficha do CRM ao lado** (jornada, parceiro, etapa, tarefas);
- **filtros do CRM**: jornada, parceiro, fila, atendente, etapa, não lidas, aguardando resposta, prazo estourado;
- atribuir e transferir conversa preservando o contexto.

**Bot (DEFINIDO), antes de passar ao humano:**
1. **identifica** quem escreve pelo telefone: afiliado conhecido, lead existente ou desconhecido; mostra a ficha ao atendente;
2. **menu e triagem**: afiliado, empresa, comprador, dúvida, falar com alguém; abre ou continua o atendimento na fila certa;
3. **responde dúvidas com IA**, usando **uma base editada no CRM** (perguntas e respostas aprovadas pelo gestor) **e documentos enviados** pelo gestor;
4. passa ao humano quando não sabe, quando pedem, ou quando o assunto é preço, comissão, contrato ou reclamação (RECOMENDADO).

O bot atende **afiliados e empresas**, em filas separadas.

**Guarda-corpos do bot (RECOMENDADO):**
- só responde com o que está na base ou nos documentos;
- nunca inventa preço, comissão, prazo ou garantia;
- toda resposta automática fica marcada como do bot no histórico;
- o gestor vê as perguntas sem resposta para alimentar a base.

**Janela de atendimento:** mensagens recebidas fora do horário são aceitas e enfileiradas, e o bot avisa o horário de retorno (PENDENTE: horários reais).

### 6.5 Afiliados

**Ficha:** dados do formulário da Renda Mosaico, o sinal `interesse` (frente clicada, lead "morno") e a frente confirmada.

**Avaliação (DEFINIDO), tudo junto:**
- **checklist de critérios** (experiência em vendas, segmento, região, rede; critérios editáveis pelo gestor);
- **nota automática inicial**, a partir das respostas e do sinal morno; a fórmula é configurável e explicada na ficha;
- **entrevista registrada**, com anotações;
- **direcionamento**: ao aprovar, o gestor define para quais frentes do portfólio o afiliado vai vender.

**Decisão:** aprovado, recusado (com motivo) ou pedir complemento.

**Liberação no Sistema Comercial (DEFINIDO):**
- **manual nesta versão**: o CRM marca "aprovado, aguardando liberação" e o admin confirma depois de criar o usuário lá;
- **automática numa fase seguinte**, por integração.

### 6.6 Parceiros e portal

- **Parceiro do portfólio:** Canella & Santos, AVENOS, Free Automóveis, Rádio 88 FM/ECOA, Bravite Tech (lista em `../../docs/ECOSSISTEMA.md`).
- **Nível de acesso configurável por parceiro (DEFINIDO)**, escolhido pelo admin:
  1. **só números agregados**: acessos, leads, conversões e vendas por landing/nicho/campanha, sem dado pessoal;
  2. **números + lista de leads** (só os dele), somente leitura;
  3. **leads + atualização de status**: marca contatado, proposta, **vendeu** (com valor) ou perdeu.
- **O portal mostra:**
  - as landings ativas dele, com acessos;
  - leads por período, nicho e campanha;
  - funil;
  - vendas convertidas;
  - gasto e custo por lead/venda das campanhas que a Mosaico roda para ele;
  - o orgânico dele, se ele conectar a conta.
- **Isolamento:** toda consulta do portal é filtrada pelo parceiro da conta, no servidor.

### 6.7 Catálogo e landings

**Catálogo (DEFINIDO):**
- hierarquia: **parceiro → oferta → campanha → nicho → landing**;
- cada landing tem uma chave de formulário, as UTMs padrão e o **subdomínio** (ex.: `canellaesantos.mosaicovende.com.br`).

**Mini CMS (DEFINIDO desde o primeiro momento):**
- o CRM edita o conteúdo da landing em blocos predefinidos: título, texto, imagens, benefícios, perguntas, formulário com os campos escolhidos e CTA;
- e as **configurações de medição por landing**: ID do GTM/GA4 e do Meta Pixel.

**Publicação à parte (DEFINIDO):**
- as landings não rodam dentro do CRM;
- um **publicador de landings** separado serve os subdomínios e lê do CRM a **versão publicada**;
- o CMS tem rascunho → prévia privada → publicar → reverter, com histórico de versões.

RECOMENDADO para os subdomínios: um registro curinga `*.mosaicovende.com.br` na Cloudflare apontando para o publicador, que descobre a landing pelo nome do host. Assim, uma landing nova não exige mexer no DNS. É entregável; a configuração da Cloudflare é uma **ação externa** e precisa de autorização.

**Pendências das landings:**
- o banner de consentimento de cookies nas landings segue o do site (Consent Mode; nada de medição antes do aceite);
- o texto de privacidade de cada landing está **PENDENTE (jurídico)**.

### 6.8 Marketing e métricas

**Fontes (DEFINIDO):**
- **contas da Mosaico**: páginas, perfis e conta de anúncios;
- **campanhas que a Mosaico roda para os parceiros**;
- **perfil orgânico do parceiro**, quando ele conecta a conta;
- **Lead Ads**: os formulários nativos entram como leads de captação.

**O que se mede:**
- anúncios: gasto, impressões, cliques, leads, custo por lead;
- orgânico: seguidores, alcance, engajamento;
- **custo até a venda**, cruzando o gasto com as vendas registradas;
- acessos das landings.

**Contas de anúncio (DEFINIDO: depende do parceiro):** algumas campanhas para parceiros saem da conta de anúncios da Mosaico; outras, da conta do próprio parceiro, operada pela Mosaico. O CRM aceita **várias conexões** de conta de anúncios (da Mosaico e por parceiro). Cada campanha do Meta é **vinculada a uma campanha do catálogo** (e daí ao parceiro, à oferta e ao nicho). Gasto não vinculado aparece como "sem campanha no catálogo" para o gestor resolver e nunca é atribuído por palpite.

**Atribuição (DEFINIDO):** UTM + identificadores de clique gravados no lead. O cruzamento campanha → lead → venda é feito no CRM.

**Honestidade dos números:** toda métrica mostra a fonte, o período e a última sincronização. Gasto vem do Meta, e venda vem do registro de venda. O CRM nunca estima uma coisa a partir da outra.

### 6.9 Vendas e comissões

**Três origens de venda (DEFINIDO):**
- **serviços da Mosaico (jornada Empresa)** (DEFINIDO): negócio, **proposta e contrato ficam no CRM**; o contrato assinado/fechado gera a venda, em "Serviços Mosaico". Os modelos de proposta e os preços estão **PENDENTE**; o CRM não traz nenhum;
- **empresas parceiras**: a venda é marcada **no portal** (nível 3) ou registrada pela Mosaico;
- **afiliados**: as **propostas e os contratos fechados no Sistema Comercial Mosaico** chegam ao CRM. O gestor acompanha tudo, incluindo valor, afiliado, parceiro e comissão.

**Comissão (DEFINIDO): calculada por regra.**
- a regra é por parceiro/oferta (e por papel: afiliado, Mosaico), cadastrada no CRM;
- a regra fica versionada, e cada venda guarda a versão usada no cálculo;
- os valores e percentuais reais estão **PENDENTE**; o CRM não traz nenhum preenchido.

**Integração com o Sistema Comercial (DEFINIDO "precisa ser integrada"):**
- o formato do contrato de dados (quais eventos, quais campos, quem é a fonte de verdade da comissão) fica para a fase de vendas;
- até lá, o CRM aceita o registro manual pelo gestor.

**Regra de ouro:** venda só existe com registro explícito de quem tem autoridade (parceiro no portal, gestor no CRM ou evento de contrato do Sistema Comercial). Proposta enviada não é venda.

### 6.10 Notificações

**Lead novo de landing de parceiro (DEFINIDO):**
- **atendente no CRM**;
- **parceiro no portal, por e-mail e por WhatsApp**;
- os avisos ao parceiro respeitam o nível de acesso dele: no nível 1, o aviso não leva dado pessoal.

**Outros avisos (RECOMENDADO):**
- alerta de prazo estourado ao atendente e ao gestor;
- aprovação de afiliado ao gestor de afiliados;
- conversa transferida.

Todo modelo de mensagem para fora passa pela identidade verbal da marca e fica versionado.

### 6.11 Painel do CEO (DEFINIDO: "tudo que um gestor comercial precisa")

- **Funil por jornada:** entrada, em andamento, ganhos e perdidos, conversão por etapa, por jornada, parceiro, nicho e campanha, com período e comparação.
- **Equipe e prazos:**
  - tempo até o primeiro contato;
  - leads parados;
  - tarefas atrasadas;
  - desempenho por atendente;
  - volume e tempo de resposta no WhatsApp.
- **Dinheiro:** vendas, valores e comissões por parceiro, por afiliado e por período.
- **Marketing:**
  - gasto, custo por lead e por venda, retorno por campanha;
  - orgânico;
  - acessos das landings.
- **Afiliados:**
  - cadastros;
  - em avaliação;
  - aprovados e recusados;
  - tempo de avaliação;
  - "mornos" vs. frios.
- Os KPIs mostram **fonte e definição** ao passar o mouse.

## 7. Design do sistema (interface)

DEFINIDO:
- **cores do institucional transferidas para o sistema**, em versão suave para uso prolongado;
- ~~Work Sans~~ e ~~Phosphor duotone~~: **no CRM, Geist e Lucide desde 06/12/2026** (DEFINIDO pelo usuário; site e landings seguem com Work Sans). Texto original mantido por histórico: Work Sans auto-hospedada e ícones Phosphor duotone.

RECOMENDADO:
- base clara e neutra (branco e cinzas funcionais) para a maior parte da tela;
- **`#F25017`** só para a ação principal, o item ativo e o foco;
- **`#FB8627`** e tons claros do laranja (tints) para destaques suaves, seleção e badges;
- cores de status (sucesso, aviso, erro, info) como **tokens funcionais**, com contraste AA, sem neon, ciano, roxo ou gradientes;
- logo: só os SVGs oficiais. O logo é branco, então a área do logo no CRM fica sobre laranja ou grafite (não existe variante escura);
- botões: primário laranja; secundário neutro com borda; terciário/ghost; destrutivo em vermelho funcional;
- estados de foco visíveis em todos;
- tela densa e legível (tabelas, filtros, painéis laterais), modo claro primeiro.

Modo escuro fica para depois. O Sistema Comercial já tem um (`../../../Sistema-Propostas-kanban/docs/19-tema-dark-mosaico.md`), que serve de referência.

## 8. Fases de entrega (RECOMENDADO; a Fase 1 é DEFINIDO)

| Fase | Entrega | Funciona de ponta a ponta quando… |
| --- | --- | --- |
| **0. Fundação** | Produto criado (`/novo-produto`), stack decidida, módulos vazios com as regras de dependência, Acesso interno, auditoria, outbox, design system do CRM | Um admin entra no CRM e vê a casca com o design system |
| **1. Captura + fila** (DEFINIDO como primeira) | Porta de entrada com chave de formulário; catálogo mínimo (parceiro/oferta/campanha/nicho/landing); site Renda e `/para-empresas` conectados; fila por jornada; rodízio e carteira; funil padrão; próxima ação; prazo e alerta; dedupe na jornada; atribuição; avisos no CRM; painel inicial de funil e equipe | Um envio real do site cai na fila certa, com dono, prazo e origem, e aparece no painel |
| **2. Afiliados** | Ficha, checklist, nota, entrevista, direcionamento, liberação manual | Um cadastro da Renda Mosaico é avaliado e marcado como liberado |
| **3. Portal do parceiro** | Contas de portal (Clerk), três níveis de acesso, venda marcada no portal, avisos por e-mail | A Canella entra e vê só os dados dela, no nível liberado |
| **4. WhatsApp** | Z-API, inbox estilo WhatsApp Web, filas, bot (identificação, menu, IA com base e documentos), aviso ao parceiro por WhatsApp | Uma mensagem recebida passa pelo bot e chega ao atendente certo, com a ficha ao lado |
| **5. Landings** | Mini CMS, versões, publicador por subdomínio, medição por landing, ECOA por API | Uma landing nova é publicada em `<parceiro>.mosaicovende.com.br` e os leads dela entram na fila |
| **6. Marketing** | Conexões Meta (Mosaico e parceiros), Lead Ads, orgânico, custo até a venda, painel de marketing | O CEO vê gasto → leads → vendas por campanha |
| **7. Vendas e comissões** | Propostas e contratos de serviços Mosaico no CRM; regras de comissão versionadas; integração com o Sistema Comercial (propostas/contratos de afiliados); liberação automática de afiliado | Um contrato fechado por afiliado aparece no CRM com a comissão calculada |
| Depois | Importação de bases, lead de parceiro → afiliado, Conversões para o Meta, agenda, modo escuro | — |

O painel do CEO cresce a cada fase, com as visões que os dados daquela fase permitem.

## 9. Fica a critério do construtor

Na fase de stack e no plano de implementação:
- tecnologias, bibliotecas, ORM, hospedagem e ferramenta de filas/tarefas;
- partir da stack do `../../Site-Mosaico/`, justificando cada dependência nova no `progress.md`;
- nomes de tabelas e schemas, formato exato das APIs, paginação e códigos de erro (seguindo o padrão de `../../Site-Mosaico/docs/backend-planejado.md` §7);
- o modelo de IA do bot e a forma de indexar os documentos, desde que respeitados os guarda-corpos de §6.4;
- a forma do painel (componentes e gráficos), desde que cada número mostre fonte e definição;
- a estratégia de testes, com a exigência da Arquitetura Limpa: casos de uso testáveis sem banco, com integração e E2E por cima.

## 10. Decisões do construtor (do agente, para conferência)

Tomadas depois da revisão independente. O usuário pode corrigir qualquer uma.

1. **Nenhum lead se perde por falta de responsável.**
   - Uma chave de formulário só pode ser **ativada** se a fila dela tiver ao menos um responsável ativo.
   - Se, na hora do envio, ninguém da fila estiver disponível, o lead é **aceito** e cai na **fila de reserva do gestor geral**, com alerta.
   - O envio nunca é recusado por isso.
   - Isso substitui o "captação bloqueada" do `backend-planejado.md`.
2. **Distribuição.**
   - O rodízio acontece **dentro da carteira**: a carteira define quem entra no rodízio daquela fila.
   - "Disponível" = interruptor manual do atendente **e** dentro do horário de trabalho dele.
   - O prazo de primeiro contato conta em **horário de atendimento**: um lead que chega fora dele começa a contar no próximo expediente.
   - Prazo estourado → alerta ao atendente e ao gestor. A redistribuição é **feita pelo gestor**. A redistribuição automática existe como opção por fila, desligada por padrão.
3. **A Mosaico no catálogo.**
   - A própria Mosaico é uma **conta interna** do catálogo, na mesma hierarquia, com as ofertas "Renda Mosaico" (jornada Afiliado) e os cinco serviços (jornada Empresa).
   - Campanhas e anúncios da Mosaico se vinculam a ela.
   - Ela nunca tem portal.
4. **O mini CMS gere só as landings publicadas pelo publicador.** O conteúdo do Site-Mosaico continua no código do site (`content/site.ts`), e o §4 do `backend-planejado.md` (CMS do site) sai do escopo.
5. **Portal com um login por empresa (DEFINIDO na rodada 4).**
   - A auditoria registra a **conta** da empresa, não a pessoa.
   - Risco registrado: a credencial compartilhada não identifica quem fez cada ação.
   - A troca para usuários individuais fica como evolução.
   - Só o admin cria e libera contas.
6. **"Pronto" da Fase 1** = funcionando em ambiente **local/homologação com dados de teste**, com o formulário do site apontando para a API de homologação.
   - **Ir para produção é um passo separado**, que exige o aceite LGPD aprovado, a hospedagem, o domínio e a proteção anti-robô.
   - Cada um desses itens é uma ação externa com autorização expressa.
7. **Ordem de grandeza assumida:**
   - centenas de leads por dia;
   - até cerca de 20 atendentes;
   - centenas de conversas de WhatsApp por dia.

   O desenho não pode impedir o crescimento além disso, mas não precisa otimizar para milhares agora.

## 11. Pendências (não inventar; PENDENTE)

- **Jurídico/LGPD:** base legal, aceite das landings, compartilhamento de dados com o parceiro, retenção, uso de IA nas conversas.
- Valores e regras reais de comissão por parceiro/oferta.
- Contrato de integração com o Sistema Comercial (eventos de proposta/contrato, criação de usuário).
- Formato técnico da API do ECOA (o conteúdo já está definido: interessados em anunciar na Rádio 88).
- Horários de atendimento, prazos de primeiro contato por fila e critérios iniciais da avaliação de afiliados.
- Contas e acessos reais: Meta Business, Z-API, Clerk, Cloudflare. Todos são ações externas com autorização.
- Nome final do produto e da pasta. RECOMENDADO: `CRM-Operacao-Mosaico/` via `/novo-produto`.
