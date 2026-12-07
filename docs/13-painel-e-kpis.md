# 13 — Painel e KPIs

Criado em 04/12/2026 (Fase 1, Tarefa K, T1.9). Define cada número do painel inicial: o que conta, de onde vem e quem vê. A tela mostra a mesma definição e a mesma fonte ao passar o mouse e no foco do teclado. A fonte única do texto é `KPIS_PAINEL` em `packages/contracts/src/painel.ts`. Ao mudar uma definição, mude lá e aqui juntos.

## Regras gerais

- **Implementado, Fase 1.** Rotas `GET /api/crm/v1/painel/funil` e `GET /api/crm/v1/painel/equipe`. Tela `/painel` no CRM.
- **Jornadas nunca somadas.** Toda linha sai rotulada pela jornada (`AFILIADO`, `EMPRESA`, `COMPRADOR_PARCEIRO`). Não existe total geral, nem na API, nem na tela. Teste `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`.
- **Categoria base.** O funil conta pela categoria base da etapa atual (Novo, Em andamento, Ganho, Perdido), nunca pelo nome da etapa. Assim, funis com etapas de nomes diferentes são contados da mesma forma. Teste `conversao_usa_categoria_base`.
- **Comparação entre períodos.** Leads recentes ainda podem mudar de etapa. Por isso a comparação com o período anterior favorece o período mais antigo, que teve mais tempo para ganhar ou perder. A tela diz isso na definição da conversão.
- **Período.** São datas locais (America/Sao_Paulo) num intervalo fechado de no máximo 366 dias. O período anterior tem o mesmo número de dias e termina na véspera do início.
- **Coorte.** Os números do funil e do tempo até o primeiro contato olham os leads que **entraram** no período, pela situação de **hoje**. Os números "agora" (leads parados, tarefas atrasadas) não dependem do período.
- **Metas: [PENDENTE].** Nenhuma meta foi definida pela gestão. O painel não mostra alvo, semáforo nem comparação com meta.
- **Ganho não é venda.** Venda só existe com registro explícito de quem tem autoridade (Fase 7).
- **Sem dado pessoal.** O painel mostra só agregados. Aparecem nomes de conta, campanha, nicho e da equipe, nunca nome nem contato de lead.

## Fonte: visões SQL do schema `painel`

Foram criadas na migration `packages/database/prisma/migrations/20261204120000_painel_visoes` e ajustadas na `20261204180000_painel_grade_vazia_e_equipe` (rodada de correção 1). Pela regra R6, estas visões são a **única** leitura entre schemas permitida. O código do módulo `apps/api/src/modules/painel` lê só `painel.*`, e o teste de arquitetura `painel_nao_importa_casos_de_uso_de_outros_modulos` impede que ele importe outro módulo. A única exceção é o `index.ts` do `acesso`: o tipo do usuário da sessão e a matriz `CAPACIDADES_POR_PERFIL`. O teste `codigo_do_painel_nao_cita_tabelas_de_outros_schemas` confere o texto do SQL: nenhum arquivo do módulo cita `atendimento.`, `catalogo.`, `acesso.`, `infra.` e outros schemas.

**Mudança de coluna usada pelas visões.** Uma migration que renomeie ou mude o tipo de uma coluna lida por `painel.funil` ou `painel.equipe` precisa de `DROP VIEW` e recriar a visão na mesma migration. O PostgreSQL recusa alterar coluna de que uma visão depende, e `CREATE OR REPLACE VIEW` não remove nem renomeia colunas da visão. Uma migration aplicada nunca é editada: o ajuste vai numa migration nova.

| Visão / função | Conteúdo |
| --- | --- |
| `painel.funil` | Um lead por linha: jornada, conta, campanha e nicho (ids e nomes do catálogo), categoria base da etapa atual e data de entrada |
| `painel.equipe` | Um lead por linha com estes dados: o responsável e o nome dele; a categoria base; a entrada; o primeiro contato (a primeira tarefa CONCLUÍDA); os minutos úteis até ele, medidos na grade da fila **atual** do lead (`lead.filaId`, que a redistribuição pode trocar); e a tarefa aberta, com o vencimento |
| `painel.minutos_uteis(inicio, fim, grade)` | Minutos dentro da grade semanal `[{dia, inicio, fim}]`, no fuso America/Sao_Paulo. Segue a mesma convenção do `horario.ts` do atendimento: `fim` excluído e 1440 = meia-noite seguinte. Feriados contam como dia útil, pois não há calendário aprovado. Grade nula ou vazia devolve `NULL` (sem horário), nunca 0 |

## KPIs

| KPI | Definição | Fonte |
| --- | --- | --- |
| Entradas | Leads que entraram no período (data de criação do lead), por jornada | `painel.funil` (`entrou_em`) |
| Novos | Dos que entraram no período, quantos estão hoje numa etapa de categoria Novo | `painel.funil` (`categoria_base`) |
| Em andamento | Idem, categoria Em andamento | `painel.funil` |
| Ganhos | Idem, categoria Ganho, em qualquer funil. Não é venda registrada | `painel.funil` |
| Perdidos | Idem, categoria Perdido | `painel.funil` |
| Conversão | Ganhos ÷ entradas do período, na mesma jornada. Sem entradas, não é calculada ("—"). Leads recentes ainda podem mudar de etapa, então a comparação favorece o período mais antigo | `painel.funil` |
| Tempo até o primeiro contato | Mediana, em minutos úteis, entre a entrada e a conclusão da primeira tarefa do lead. Conta só o horário de atendimento da fila atual do lead; feriados contam como dia útil, pois não há calendário aprovado. A tela mostra o n ao lado ("2 h 00 min úteis (n = 3)"): quantos leads foram medidos. Considera os leads que entraram no período | `painel.equipe` (`minutos_uteis_primeiro_contato`) |
| Aguardando primeiro contato | Leads do período sem nenhuma tarefa concluída | `painel.equipe` |
| Sem horário para medir | Leads do período com primeiro contato, cuja fila atual não tem horário (ou o lead está sem fila). Ficam fora da mediana | `painel.equipe` (`minutos_uteis_primeiro_contato` nulo com `primeiro_contato_em` preenchido) |
| Leads parados | **Agora**: leads abertos (Novo ou Em andamento) sem próxima ação em dia, ou seja, sem tarefa aberta ou com ela vencida. Um limite de "dias parado" é **[PENDENTE]** da gestão | `painel.equipe` |
| Tarefas atrasadas | **Agora**: tarefas abertas e vencidas de leads abertos. A contagem é **distinta por tarefa**, nunca por evento, porque o `PrazoEstourado` pode sair de novo na redistribuição manual | `painel.equipe` (`tarefa_aberta_id`) |

O **desempenho por atendente** repete, por responsável **e por jornada**, estes KPIs: entradas, ganhos, perdidos, mediana do tempo até o primeiro contato (com o n), leads parados e tarefas atrasadas.

**Consulta da equipe.** Uma consulta só, sobre uma base `MATERIALIZED` que lê da visão apenas os leads que entraram desde o início do período anterior **ou** ainda estão abertos. O tempo útil é calculado uma vez por lead, e `GROUPING SETS` devolve as linhas por jornada e por atendente. A linha "Sem responsável" junta os leads sem dono.

**Decisão de construção (RECOMENDADO, revisar com a gestão):**
- "Primeiro contato" é a conclusão da primeira tarefa do lead, não a primeira mudança de etapa. A tarefa inicial da distribuição se chama "Fazer o primeiro contato". Se a redistribuição automática a trocou, vale a que for concluída primeiro.
- "Parado" é medido pela próxima ação, sem um limite de dias.

## Afiliados (plano 005, Tarefa G) — RECOMENDADO

Seção **Afiliados (Renda Mosaico)** do painel, em `GET /painel/afiliados`. Só CEO e gestor de afiliados (capacidade `afiliados.avaliar`); gestor de parceiro e atendente não recebem a seção nem a chamada. A seção não aparece quando o filtro de jornada é outra, nem com filtro de conta, campanha ou nicho (afiliados não têm essas dimensões). Nunca se soma com EMPRESA nem COMPRADOR_PARCEIRO, e toda linha sai com o rótulo "Afiliado (Renda Mosaico)".

Os números valem para os cadastros **recebidos no período** e dizem o **estado de hoje** de cada um.

| KPI | Definição | Fonte |
| --- | --- | --- |
| Cadastros | Leads AFILIADO recebidos no período (data em que a captação os recebeu) | `painel.afiliados` (`recebido_em`) |
| Em avaliação | Dos cadastros, estado atual `EM_AVALIACAO` ou `COMPLEMENTO_PEDIDO` | `painel.afiliados` (`estado_avaliacao`) |
| Sem avaliação aberta | Dos cadastros, os que ainda não têm avaliação (a ficha não a abriu) | `painel.afiliados` (`estado_avaliacao` nulo) |
| Aprovados, aguardando liberação | Dos cadastros, estado atual `APROVADO_AGUARDANDO_LIBERACAO`. Aprovar não é liberar | `painel.afiliados` |
| Recusados | Dos cadastros, estado atual `RECUSADO` | `painel.afiliados` |
| Liberados | Dos cadastros, estado atual `LIBERADO` (liberação confirmada pelo CEO). Não é venda nem comissão | `painel.afiliados` |
| Tempo médio de avaliação | Média, em horas **corridas** (não úteis), do recebimento até a **primeira** decisão APROVAR ou RECUSAR. Só cadastros do período que já têm essa decisão. Reabrir não muda a primeira decisão | `painel.afiliados` (`recebido_em`, `primeira_decisao_em`) |
| Mornos | Dos cadastros, os que têm o sinal de interesse ("Quero indicar") gravado | `painel.afiliados` (`morno`) |
| Frios | Dos cadastros, os sem o sinal de interesse | `painel.afiliados` (`morno`) |

**Colunas da visão `painel.afiliados`** (uma linha por lead AFILIADO, sem nome, contato, anotação, motivo ou observação): `lead_id`, `recebido_em`, `estado_avaliacao`, `primeira_decisao_em`, `morno`. O teste `visao_afiliados_sem_dado_pessoal` confere essa lista exata.

**Resposta de `GET /painel/afiliados`:** os campos são `cadastros`, `emAvaliacao`, `semAvaliacao`, `aprovados`, `recusados`, `liberados`, `tempoMedioAvaliacaoHoras` (`null` sem decisão no período), `mornos`, `frios` e `definicoes` (texto e fonte de cada KPI, vindos de `KPIS_PAINEL_AFILIADOS`). O campo `semAvaliacao` foi acrescentado no contrato (plano 005, Tarefa G): sem ele a soma dos estados não fecha com os cadastros. Os cinco contadores de estado (`emAvaliacao`, `semAvaliacao`, `aprovados`, `recusados`, `liberados`) cobrem todos os estados mais o "sem avaliação", então a soma dá o total de cadastros do período.

**Decisões de construção (RECOMENDADO, confirmar com o usuário no fechamento):**
- Os estados são os de hoje, não os do período: um cadastro recebido em outubro e aprovado em dezembro conta como "aprovado" no período de outubro.
- "Aprovados" e "Liberados" são disjuntos (aguardando liberação e liberado), para que a soma não conte duas vezes.
- O tempo é medido em horas corridas, sem calendário de feriados, e usa a média (não a mediana). Os cadastros sem decisão não entram.
- Não há recorte por conta direcionada na visão. A conta direcionada aparece na lista "Aprovados para esta empresa" (Empresas › Afiliados), que já é o recorte por empresa. Uma contagem por conta na visão ficou como ampliação possível, sem coluna nova por enquanto.

## Quem vê (D7)

Escopo decidido no servidor, a partir do banco do CRM (nunca do Clerk nem do cliente):

| Perfil | Vê |
| --- | --- |
| CEO | Tudo; filtros opcionais de jornada, conta, campanha e nicho |
| Gestor de afiliados | Só a jornada AFILIADO. Pedir outra jornada responde `NAO_ENCONTRADO` |
| Gestor de parceiro | Só a conta escolhida, sempre da carteira. Com mais de uma conta, a conta é obrigatória e a tela mostra o seletor limitado às dele. Com uma, ela é a padrão. Conta fora da carteira responde `NAO_ENCONTRADO`. Sem conta na carteira, `SEM_PERMISSAO` |
| Atendente | Não vê o painel (403). O spec reserva o painel ao CEO e aos gestores (§4, §6.11), e a matriz de capacidades não dá `painel.ver` ao atendente |

O domínio confere duas coisas: o perfil e a capacidade `painel.ver` da matriz do `acesso` (`atorPainelDe`). Sem a capacidade, nem o CEO vê. O teste `painel_segue_a_capacidade_painel_ver_da_matriz` cruza todos os perfis com a matriz.

## Painel do portal (plano 006, Fase 3) — implementado em 07/12/2026

O portal do parceiro (`/api/portal/v1`) lê as visões `painel.funil`, `painel.vendas_conta` e `painel.landings_conta`, sempre com o filtro da conta da sessão. Nenhum número do portal vem de outra fonte. Os números valem para **todos os leads da conta** no período; a lista com dado pessoal mostra **só os leads entregues**.

**Período:** 7, 30 ou 90 dias (padrão 30), com comparação com o período anterior de mesma duração. Datas em horário de São Paulo.

| Número | Definição | Fonte |
| --- | --- | --- |
| Entradas | Leads da conta que entraram no funil no período (`entrou_em`) | `painel.funil` |
| Novos | Dessas entradas, as que estão hoje em etapa de categoria `NOVO` | `painel.funil` |
| Em andamento | Dessas entradas, as que estão hoje em etapa de categoria `EM_ANDAMENTO` | `painel.funil` |
| Ganhos | Dessas entradas, as que estão hoje em etapa de categoria `GANHO` | `painel.funil` |
| Perdidos | Dessas entradas, as que estão hoje em etapa de categoria `PERDIDO` | `painel.funil` |
| Conversão | Ganhos ÷ entradas (0 a 1). Vazio sem entradas | calculado a partir do funil |
| Vendas | Quantidade e valor (em centavos) das vendas **registradas** no período. Nesta fase, a origem é `PORTAL` | `painel.vendas_conta` |
| Landings | Landings cadastradas da conta, com nome e subdomínio. **Acessos ficam para a Fase 5** (`[PENDENTE: chega com a Fase 5]`) | `painel.landings_conta` |

**Regras de leitura (DEFINIDO e RECOMENDADO):**
- Venda só existe com registro explícito. No CRM interno, a etapa Ganho não cria venda nesta fase. No portal, a venda é registrada pelo parceiro, com valor. "Vendas" mostra as vendas registradas da conta.
- Os contadores de estado (novos, em andamento, ganhos, perdidos) são o estado de hoje dos leads recebidos no período, como na seção Afiliados deste documento.
- Vendas e landings não têm dado pessoal: só ids, nomes de catálogo e contagens.
- O funil do portal agrupa por campanha (`agrupamento: "campanha"`), com uma linha por campanha da conta.
- Os números do portal não somam com outras jornadas. Só a jornada `COMPRADOR_PARCEIRO` aparece no portal.

**Visões criadas na Fase 3:** `painel.landings_conta` (migration `20261207140000_painel_portal`) e `painel.vendas_conta` (migration `20261207150100_vendas`). Ambas são só leitura e não guardam dado pessoal.
