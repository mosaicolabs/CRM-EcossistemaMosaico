# 13 — Painel e KPIs

Criado em 04/12/2026 (Fase 1, Tarefa K, T1.9). Define cada número do painel inicial: o que conta, de onde vem e quem vê. A tela mostra a mesma definição e a mesma fonte ao passar o mouse e no foco do teclado. A fonte única do texto é `KPIS_PAINEL` em `packages/contracts/src/painel.ts`. Ao mudar uma definição, mude lá e aqui juntos.

## Regras gerais

- **Implementado, Fase 1.** Rotas `GET /api/crm/v1/painel/funil` e `GET /api/crm/v1/painel/equipe`. Tela `/painel` no CRM.
- **Jornadas nunca somadas.** Toda linha sai rotulada pela jornada (`AFILIADO`, `EMPRESA`, `COMPRADOR_PARCEIRO`). Não existe total geral, nem na API, nem na tela. Teste `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`.
- **Categoria base.** O funil conta pela categoria base da etapa atual (Novo, Em andamento, Ganho, Perdido), nunca pelo nome da etapa. Assim, funis com etapas de nomes diferentes somam certo. Teste `conversao_usa_categoria_base`.
- **Período.** São datas locais (America/Sao_Paulo) num intervalo fechado de no máximo 366 dias. O período anterior tem o mesmo número de dias e termina na véspera do início.
- **Coorte.** Os números do funil e do tempo até o primeiro contato olham os leads que **entraram** no período, pela situação de **hoje**. Os números "agora" (leads parados, tarefas atrasadas) não dependem do período.
- **Metas: [PENDENTE].** Nenhuma meta foi definida pela gestão. O painel não mostra alvo, semáforo nem comparação com meta.
- **Ganho não é venda.** Venda só existe com registro explícito de quem tem autoridade (Fase 7).
- **Sem dado pessoal.** O painel mostra só agregados. Aparecem nomes de conta, campanha, nicho e da equipe, nunca nome nem contato de lead.

## Fonte: visões SQL do schema `painel`

Ficam na migration `packages/database/prisma/migrations/20261204120000_painel_visoes`. Pela regra R6, estas visões são a **única** leitura entre schemas permitida. O código do módulo `apps/api/src/modules/painel` lê só `painel.*`, e o teste de arquitetura `painel_nao_importa_casos_de_uso_de_outros_modulos` impede que ele importe outro módulo. A única exceção é o tipo do usuário da sessão, que vem do `index.ts` do `acesso`.

| Visão / função | Conteúdo |
| --- | --- |
| `painel.funil` | Um lead por linha: jornada, conta, campanha e nicho (ids e nomes do catálogo), categoria base da etapa atual e data de entrada |
| `painel.equipe` | Um lead por linha com estes dados: o responsável e o nome dele; a categoria base; a entrada; o primeiro contato (a primeira tarefa CONCLUÍDA); os minutos úteis até ele, medidos na grade da fila de origem; se a fila tem horário; e a tarefa aberta, com o vencimento |
| `painel.minutos_uteis(inicio, fim, grade)` | Minutos dentro da grade semanal `[{dia, inicio, fim}]`, no fuso America/Sao_Paulo. Segue a mesma convenção do `horario.ts` do atendimento: `fim` excluído e 1440 = meia-noite seguinte. Feriados não entram, porque não há calendário aprovado |

## KPIs

| KPI | Definição | Fonte |
| --- | --- | --- |
| Entradas | Leads que entraram no período (data de criação do lead), por jornada | `painel.funil` (`entrou_em`) |
| Novos | Dos que entraram no período, quantos estão hoje numa etapa de categoria Novo | `painel.funil` (`categoria_base`) |
| Em andamento | Idem, categoria Em andamento | `painel.funil` |
| Ganhos | Idem, categoria Ganho, em qualquer funil. Não é venda registrada | `painel.funil` |
| Perdidos | Idem, categoria Perdido | `painel.funil` |
| Conversão | Ganhos ÷ entradas do período, na mesma jornada. Sem entradas, não é calculada ("—") | `painel.funil` |
| Tempo até o primeiro contato | Mediana, em minutos úteis, entre a entrada e a conclusão da primeira tarefa do lead. Conta só o horário de atendimento da fila de origem. Considera os leads que entraram no período | `painel.equipe` (`minutos_uteis_primeiro_contato`) |
| Aguardando primeiro contato | Leads do período sem nenhuma tarefa concluída | `painel.equipe` |
| Sem horário para medir | Leads do período com primeiro contato, cuja fila de origem não tem horário. Ficam fora da mediana | `painel.equipe` (`tem_horario`) |
| Leads parados | **Agora**: leads abertos (Novo ou Em andamento) sem próxima ação em dia, ou seja, sem tarefa aberta ou com ela vencida. Um limite de "dias parado" é **[PENDENTE]** da gestão | `painel.equipe` |
| Tarefas atrasadas | **Agora**: tarefas abertas e vencidas de leads abertos. A contagem é **distinta por tarefa**, nunca por evento, porque o `PrazoEstourado` pode sair de novo na redistribuição manual | `painel.equipe` (`tarefa_aberta_id`) |

O **desempenho por atendente** repete, por responsável **e por jornada**, estes KPIs: entradas, ganhos, perdidos, mediana do tempo até o primeiro contato, leads parados e tarefas atrasadas. A linha "Sem responsável" junta os leads sem dono.

**Decisão de construção (RECOMENDADO, revisar com a gestão):**
- "Primeiro contato" é a conclusão da primeira tarefa do lead, não a primeira mudança de etapa. A tarefa inicial da distribuição se chama "Fazer o primeiro contato". Se a redistribuição automática a trocou, vale a que for concluída primeiro.
- "Parado" é medido pela próxima ação, sem um limite de dias.

## Quem vê (D7)

Escopo decidido no servidor, a partir do banco do CRM (nunca do Clerk nem do cliente):

| Perfil | Vê |
| --- | --- |
| CEO | Tudo; filtros opcionais de jornada, conta, campanha e nicho |
| Gestor de afiliados | Só a jornada AFILIADO. Pedir outra jornada responde `NAO_ENCONTRADO` |
| Gestor de parceiro | Só a conta escolhida, sempre da carteira. Com mais de uma conta, a conta é obrigatória e a tela mostra o seletor limitado às dele. Com uma, ela é a padrão. Conta fora da carteira responde `NAO_ENCONTRADO`. Sem conta na carteira, `SEM_PERMISSAO` |
| Atendente | Não vê o painel (403). O spec reserva o painel ao CEO e aos gestores (§4, §6.11), e a matriz de capacidades não dá `painel.ver` ao atendente |

O portal (T3.4) vai reaproveitar as mesmas visões, filtradas pela conta.
