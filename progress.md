# Progresso — CRM Operação Mosaico

Registro do que foi de fato implementado e validado. Mais recente no topo.

## 2026-12-07 — Fase 3 (plano 006): fechamento, Tarefa H (branch `fase-3-portal`)

### Implementado

- **Módulos novos:** `parceiros` (política do portal, leituras por nível, ações do parceiro) e `vendas` (venda com origem `PORTAL` ou `GESTOR`, índice único `leadAtivoId`). Acesso ganhou contas de portal (`CONVIDADA`, `ATIVA`, `BLOQUEADA`) e a capacidade `portal.gerenciar` (só CEO).
- **Atendimento:** entrega ao parceiro (`POST /atendimento/leads/:id/entregar`), correção de etapa pelo gestor com motivo, etapas do funil no detalhe do lead para o parceiro (sem dado pessoal).
- **Notificações:** canais `PORTAL` e `EMAIL`; modelos versionados com copy `[PENDENTE]`; adaptador Resend escrito e desligado (provedor padrão falso). `RECUSADO` é estado final do envio: modelo sem revisão ou com `[PENDENTE]` não é reenviado.
- **CRM:** bloco de contas de portal em Configuração (convidar, liberar, bloquear), entrega na ficha do lead, aviso de entrega.
- **App `apps/portal`** (porta 5281): login pelo Clerk, casca, Início, Funil, Leads, Lead, Vendas, Landings e Avisos. Níveis 1, 2 e 3 seguem o `NivelPortal`.
- **CLI `semear-demo-portal`:** recusa `NODE_ENV=production`; idempotente; cria oferta, campanha, nicho, chave e fila EXEMPLO FICTÍCIO por conta de parceiro, 6 leads de comprador e 3 entregas por conta. Efeitos colaterais: define o horário do CEO (EXEMPLO FICTÍCIO) só se não houver horário; coloca o CEO como membro das filas EXEMPLO; não liga a disponibilidade do CEO; não reativa chave inativa (`CHAVE_INATIVA_EXISTENTE`).
- **Dependência:** `recharts@3.11.0` no portal, a mesma versão do CRM, carregada só na rota `/funil` (lazy). Justificativa na entrada da Tarefa G. Índice inicial: 663 kB (antes 965 kB).
- **Motivos novos (`MOTIVOS_ERRO`):** `CONTA_SEM_NIVEL_PORTAL`, `CONTA_PORTAL_JA_EXISTE`, `LEAD_JA_ENTREGUE`, `LEAD_ENCERRADO` e `JORNADA_SEM_ENTREGA` (`CONFLITO`); `LEAD_COM_PARCEIRO` (`SEM_PERMISSAO`); `VENDA_EXIGE_VALOR` (`VALIDACAO`). Tabela em `docs/09`.
- **Commits:** `f043fc0` (A), `8070e5f` (B), `86ece7d` (C), `6c7d561` e `31adbc2` (D), `cf9b4a9` e `f79fb1b` (E), `0c8eab1` (F), `1fcc10f`, `fefee64` e `c0be636` (G), `4aab354` (H1, CLI), `1646acd` (correções da revisão final).

### Validado

- **Testes:** API 671 (87 arquivos), CRM 160, portal 42 (13 arquivos), kernel 7, arquitetura 17 (dentro da API). `pnpm verificar` com rc 0 (26 tarefas), com `VITE_*` de teste nos builds.
- **Audit:** `pnpm audit --audit-level high` com rc 0; 1 moderada, abaixo do limiar.
- **BrowserOS neo** (1280, 1440 e 390 px), com as três contas de teste: nível 1 sem nome, telefone nem e-mail em nenhuma tela; nível 2 lista só os entregues e os números contam os 6; nível 3 move etapa, bloqueia venda sem valor e registra venda com valor, que aparece em Vendas e na linha do tempo como "Parceiro"; isolamento entre contas; bloqueio pelo CRM derruba a sessão e liberar devolve o acesso; sem rolagem horizontal da página.
- **Revisão final:** Opus, com 8 itens corrigidos e re-revisão escopada aprovada (8 de 8).

### Não validado

- E-mail real (adaptador falso; Resend desligado), convite pelo link de aceite do Clerk (contas criadas direto na instância de desenvolvimento), celular real, toque real, leitores de tela.
- Atendente movendo lead entregue de nível 3 (coberto só por teste automático; o navegador tem só o CEO).
- Atendente movendo para Ganho no CRM sem valor: o ruling da Tarefa E pedia verificar que não há erro inesperado. Não conferido no navegador, e sem teste específico.
- Token cruzado na tela com o CRM logado no mesmo navegador (coberto por teste).
- Revisão formal do `guardiao-da-marca` sobre as telas finais e do `revisor-seguranca` sobre o branch inteiro (não há registro no ledger).

### Divergências do plano

- `/leads` no nível 1 mostra "Página não encontrada" (plano: "Sem permissão"). A API responde `403 SEM_PERMISSAO`. Mantido para não revelar a rota. Está em `docs/pendencias.md` §14.
- Bloqueio revoga as sessões no Clerk: a aba aberta cai no login, mais forte que o "Sem acesso" do plano.
- Barra de abas em 390 px rola e corta "Avisos" (pendência de tela).

### Incidentes e ajustes de ambiente

- Migration `20261207133433_atendimento_entrega` foi editada depois de aplicada no `crm_dev` (faltava um `CHECK`). O `CHECK` foi aplicado e o checksum alinhado, sem reset e sem apagar dados. Só dev local.
- `crm_teste`: reparo manual durante o item 4 da revisão final (índice `modelo_mensagem` recriado, um registro de migração falho removido, tabela esvaziada). Só banco de teste.
- `.env.example` aparece modificado no working tree, sem commit. Não foi editado nesta sessão; o responsável confere antes do merge.

### Correções em entradas anteriores

- A entrada da Tarefa G dizia que a validação e as ações de mover e vender "ficavam para a Tarefa H" e que o detalhe do lead não expunha etapas. Corrigido: a API passou a expor as etapas do funil no detalhe do lead nos níveis 2 e 3 (commit `fefee64`), e mover e vender foram validados no BrowserOS neo.
- A contagem de testes do portal (40) era da Tarefa G. O total final é 42 (commit `c0be636` e revisão final).

## 2026-12-07 — Fase 3 (plano 006), Tarefa G: telas do portal (branch `fase-3-portal`)

### Feito

- **`apps/portal`**: telas Início, Funil, Leads, Lead, Vendas, Landings e Avisos, ligadas à API por `/api/portal/v1`. Níveis: menu e rotas seguem o `NivelPortal`; ações do lead só no nível 3; nível 2 só lê. Filtros (período de 7, 30 ou 90 dias, campanha e página) ficam na query da URL, só com ids e valores fixos. Valor da venda em BRL vira centavos inteiros (`1.234,56` → `123456`) e valor ≤ 0 é bloqueado no cliente. Avisos consultados a cada 60 s e marcados como lidos.
- **Dependência nova (justificativa)**: `recharts@3.11.0`, a mesma versão exata do `apps/crm`, para o gráfico do funil. Carregada só na rota `/funil` (`React.lazy`). Já estava no store do pnpm: o lockfile só ganhou a entrada do importer do portal.
- **Bundle**: o índice inicial caiu de 965 kB para 663 kB (gzip 193 kB). O gráfico (440 kB) sai do caminho inicial.
- **Testes**: 40 testes do portal passando (`pnpm --filter @mosaico-crm/portal test`), incluindo os nomes do brief. Typecheck, lint, build e `check:bundle` verdes. (Total final: 42, na entrada da Tarefa H. Correção de 07/12/2026.)

### Não validado (fica para a Tarefa H)

- Validação no BrowserOS neo nas larguras 1280, 1440 e 390 px. (Feita na Tarefa H; ver a entrada seguinte. Correção de 07/12/2026.)
- Ação de mover etapa e de registrar venda com dados reais: a API não expunha a lista de etapas do funil ao parceiro nesta entrada, e o seletor ficava bloqueado. **Corrigido na Tarefa H** (commit `fefee64`): o detalhe do lead nos níveis 2 e 3 traz as etapas do funil, sem dado pessoal. Mover e vender foram validados no BrowserOS neo.
- Seletor de nicho: a API não lista nichos por id para o parceiro. O filtro de nicho não tem controle na tela (o id continua aceito na URL).
- Copy das telas (explicações e rótulos de origem de venda, tipos de aviso) ainda sem revisão do `guardiao-da-marca`.

## 2026-12-07 — Fase 3 (Portal do parceiro): plano criado (plano 006)

### Feito

- **Plano `plans/plan-006-fase-3-portal.md`** escrito com Opus 5.5, a partir da Fase 3 do plano mestre (T3.1 a T3.5), mantendo os nomes dos testes obrigatórios, o Foco de revisão nº 1 e nº 5 e a validação no BrowserOS neo com três contas de teste. Numeração ajustada: o mestre citava `plan-005-fase-3`, mas o 005 já é a Fase 2. Status: **aguardando aprovação**. Nada foi implementado, nenhum branch foi criado e nenhuma conta externa foi aberta.
- **`main` local atualizada** para `f16f385` (merge do PR #4, Fase 2).
- **Decisões do usuário (07/12/2026, DEFINIDO):**
  - app Clerk **separado** para o portal, só a instância de desenvolvimento;
  - portal **sem 2FA** nesta fase;
  - avisos por e-mail com porta, modelos versionados e **adaptador Resend já escrito, mas desligado** (provedor padrão falso);
  - os números do portal contam todos os leads da conta, mas a lista com dado pessoal mostra **só os entregues**;
  - **só o CEO** libera, bloqueia e convida (capacidade nova `portal.gerenciar`);
  - mover para etapa Ganho no portal **exige valor** e cria a `Venda` origem `PORTAL`;
  - contas de teste nos **parceiros reais em dev** (Canella N1, AVENOS N2, Free N3), com leads EXEMPLO FICTÍCIO.
- **Desenho aprovado:** mesma API com o prefixo `/api/portal/v1` e autenticação própria; módulos novos `parceiros` e `vendas` (mínimo); app novo `apps/portal` na porta 5281, com Work Sans.

### Pendente

- Aprovação do plano e execução numa sessão nova (Sonnet, esforço alto), no branch `fase-3-portal`.
- Ações externas, só com autorização na execução:
  - criar o app Clerk do portal (desenvolvimento);
  - o usuário colocar as chaves no `.env` e os nomes das variáveis novas no `.env.example`;
  - criar as três contas `+clerk_test`.
- Fora da fase: conta Resend e domínio verificado; instância de produção do Clerk e 2FA do portal; DNS e deploy de `portal.mosaicovende.com.br`; textos dos e-mails e das telas (`[PENDENTE]` até a revisão da marca); aceite LGPD para mostrar dado pessoal ao parceiro em produção.

## 2026-12-07 — Fase 2 (plano 005): fechamento, Tarefa H (branch `fase-2-afiliados`)

### Implementado

- **Módulo `afiliados` completo (Tarefas A a G):** avaliação com estado próprio e histórico (A), critérios e nota explicável com regra versionada (A e B), entrevista, decisão (aprovar com frentes de parceiro, recusar com motivo, pedir complemento), reabertura e retomada, com `AfiliadoAprovado` pelo outbox só com ids (C), liberação manual confirmada pelo CEO e porta `SistemaComercial` com adaptador manual sem rede (D), bloco Avaliação na ficha, Configuração › Critérios e Regra da nota (E), situação da avaliação em Contatos e "Aprovados para esta empresa" (F), seção Afiliados no painel, lendo só a visão `painel.afiliados` (G).
- **Tarefa H:** teste estático `nenhum_campo_cpf_na_fase_2` (H1); revisão final do branch (Opus, com lentes de segurança e de marca): Critical 0, Important 2, Minor 9; rodada de correções em três commits (`5c58fbd`, `44895ed`, `874eb7d`): critérios desativados saem do bloco Avaliação, sugestão de movimento no funil sem mover nada, critério novo vai para o fim, marcação trava a avaliação, quem entrevistou e quem liberou aparecem na tela, "Mostrando n de total" nos aprovados, `testTimeout` de 15 s no CRM e comentários da condição da T7.4 e do índice parcial da regra.
- **Documentação:** `AGENTS.md` (estado), `docs/03` (módulo `afiliados`, portas, eventos e transações), `docs/09` (rotas, capacidades, motivos de conflito e regra de CPF), `docs/13` (KPIs do bloco Afiliados e a resposta de `GET /painel/afiliados`), `docs/pendencias.md` §13, `docs/relatorios/fase-2.md` (novo) e `plans/plan-005` (Tarefa H marcada e seção "Mudança durante a execução").
- **Commits do branch** (a partir da `main` 3115313): `0ed8a5f`, `fa4871c`, `79b3c93`, `f24f071`, `fdeb343`, `9e26231`, `3cd0ec9`, `8889e17`, `51cb145`, `f3f2b3c`, `c786312`, `1a4a8d3`, `1dd2b9b`, `553e73e`, `5c58fbd`, `44895ed`, `874eb7d` e o commit de documentação desta tarefa.
- **Publicação (07/12/2026, autorizada pelo usuário):** branch `fase-2-afiliados` enviado ao `origin` e PR #4 aberto para a `main` pelo BrowserOS neo (o `gh` não está instalado). O merge fica com o usuário; o CI do repositório só roda por disparo manual.

### Validado

- **Portão:** `pnpm verificar --force` verde em 21 de 21 tarefas no commit `874eb7d` (API 581 testes, CRM 151, UI 30, contratos 18, kernel 7; `check:bundle` sem Phosphor nem Work Sans). Os três testes do CRM que estouravam o tempo sob carga (no portão de `553e73e`) passaram a ter `testTimeout` de 15 s.
- **Audit:** `pnpm audit --audit-level high` sem alerta alto (1 moderada, a mesma que já existia). Rodado em `553e73e` (H3); a rodada de correções não repetiu o audit.
- **Testes de concorrência e de dado pessoal** (PostgreSQL de teste, duas transações reais): `decisao_concorrente_gera_um_evento`, `aprovar_e_recusar_ao_mesmo_tempo_da_uma_so_decisao`, `liberar_duas_vezes_da_conflito`, `entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento`, `nenhuma_chamada_externa_no_adaptador_manual`, `nenhum_campo_cpf_na_fase_2`.
- **Roteiro no BrowserOS neo** (CEO logado, dados EXEMPLO FICTÍCIO, 1280, 1440 e 390 px): porta pública por `curl` (201; dedupe por telefone visto); avaliação com critérios, nota decomposta e recálculo; entrevista com nome de quem entrevistou; complemento e retomada; recusar e reabrir com motivo; alertas de aprovar sem conta e recusar sem motivo; clique duplo (uma decisão, um evento só com ids, uma liberação); sino ao recarregar; "Aprovados para esta empresa" e liberação com o nome de quem liberou; filtro de situação na URL, que persiste ao recarregar; Configuração › Critérios e Regra da nota; Painel de afiliados com a soma fechando; 1440 e 390 px sem rolagem horizontal da página em seis telas; Tab com foco visível; contraste mínimo de 5,2:1; erro concorrente na folha e toast de erro com a mensagem do catálogo; logs sem dado pessoal; URLs só com ids. Depois das correções, conferidos no navegador: I1, I2, M2, M3 e M6.

### Não validado

- Console do navegador: a ferramenta de navegador não expôs o console nesta sessão.
- Foco voltando ao gatilho depois de Escape (o overlay do agente interfere).
- Badge "Frente do lead": as contas do `crm_dev` não têm `codigoFrente`.
- Aviso em tempo real sem recarregar a página (o WebSocket segue bloqueado no BrowserOS neo para `127.0.0.1`).
- Perfis sem login de teste no navegador: gestor de afiliados, atendente e gestor de parceiro (cobertos só por testes automáticos).
- Aviso de reenvio do formulário com aviso próprio no bloco Avaliação (hoje aparece só na linha do tempo).
- Revisões formais: o subagente `revisor-seguranca` não rodou, e o `guardiao-da-marca` não rodou em E, F e G (a revisão final usou as duas lentes).

### Minors adiados

- Telas: a tabela da Nota corta a coluna Pontos em 390 px (rola dentro da tabela); o botão Confirmar tem 36 px de altura; critério criado depois aparece como "Sem marcação" numa avaliação já decidida; testes de nome cobrem só o ramo "Você", e o rótulo "Liberado em —." não é alcançado.
- Backend e testes (triagem completa em `final-review.md`): `ConflitoDeUnicidade` em `publicarNovaVersao` não vira `CONFLITO` com motivo (inalcançável sob o lock); `traduzindoRegra` duplica `traduzindo`; `proximaOrdem` sem trava; `prisma format` com 32 linhas de drift que já existiam; fiação Prisma da porta de situação sem teste HTTP; asserção fraca em `restricoes_de_70_mil_ids`; testes de tela sem fase vermelha; regex depois de `)` no teste `sem-cpf`.
- Todos estão em `docs/pendencias.md` §13.

### Incidente de ambiente

- De cerca de 07:24 a cerca de 08:15 de 07/12/2026, os containers perderam saída HTTPS (ECONNRESET até para um domínio de teste; o host estava ok). A API respondeu 503 porque não alcançava o Clerk. `docker compose restart api` não resolveu. O reinício do Docker Desktop foi pedido ao usuário. A rede voltou por volta de 08:15; a causa e a ação que a restabeleceram não estão registradas. O roteiro foi pausado nesse intervalo e retomado depois.

### Desvios do plano

- A revisão formal de segurança e de marca não foi feita como subagente; ver "Não validado".
- Commits de documentação anteriores (`d195fd5` e `9e26231`) levam trailer Sonnet; os de implementação levam o modelo real (Haiku, e Opus na Tarefa C).
- Decisões de execução (divisão da Tarefa H, rulings de A a G e do pré-voo) estão em `plans/plan-005-fase-2-afiliados.md`, seção "Mudança durante a execução (07/12/2026)".

## 2026-12-07 — Fase 2, Tarefa E: avaliação de afiliados na ficha e configuração (plano 005, branch `fase-2-afiliados`)

### Implementado

- **Ficha do lead `AFILIADO`:** bloco Avaliação (só com `afiliados.avaliar`): critérios com "Atende / Não atende / Não se aplica", entrevistas, nota (com "[PENDENTE] — regra não configurada" sem regra), decisão em folha lateral (Aprovar com empresas do direcionamento, Recusar com motivo, Pedir complemento), reabertura e liberação. "Confirmar liberação" só com `afiliados.liberar`, em `AlertDialog`.
- **Configuração › Critérios de avaliação** e **Configuração › Regra da nota** (lazy, `afiliados.avaliar`).
- **API:** `GET /api/crm/v1/afiliados/contas-parceiro` (`afiliados.avaliar`, `{ itens: [{ id, nome, codigoFrente }] }`); a resposta da avaliação traz `liberacao` (quem e quando; observação não volta).
- **Pacote `ui`:** `RadioGroup` novo, sobre o `radix-ui` já presente (sem dependência nova).

### Validado

- TDD: testes novos vistos vermelhos antes da implementação (404 nas rotas, componentes inexistentes).
- `pnpm verificar --concurrency=2` verde: 21 tarefas; API 559, CRM 135, UI 30, contratos 12, kernel 7.
- `pnpm audit --audit-level high`: sem alta (1 moderada).
- Correção da revisão (rodada 1): estados de carga e erro por seção (critérios, contas), diálogo de liberação preso durante o envio, alvos de 44 px nas linhas com rótulo, ações dos critérios num menu da linha (cabem em 390 px, checado no BrowserOS neo). `configure({ asyncUtilTimeout: 5000 })` no setup do CRM. `pnpm verificar` na concorrência padrão verde em duas rodadas com `--force` (sem cache); a falha de timeout em `test/contatos.test.tsx` não voltou.
- BrowserOS neo, CRM em `127.0.0.1:5280` (CEO), em ~1414, 1280 e 390 px: bloco e folha de decisão; erro local "Escolha ao menos uma empresa"; aprovação com toast "Decisão registrada."; diálogo de liberação aberto e cancelado; Critérios e Regra da nota. Em 390 px o bloco quebra bem; a tabela de critérios tem rolagem horizontal e as ações "Editar" e "Reativar" ficam fora da largura visível.

### Não validado

- Confirmar a liberação no navegador (o lead de teste ficou em `APROVADO_AGUARDANDO_LIBERACAO`); entrevista, reabertura e recalcular não foram exercitados no navegador.
- Foco por teclado, contraste medido e alvo de toque real: a emulação não ativa `pointer-coarse`.
- Revisão do `revisor-seguranca` não feita (sem subagentes nesta tarefa).

### Desvios do plano

- A observação da liberação não volta pela API (texto livre; contrato `RespostaLiberacao` só com quem e quando).
- Tarefa E não inclui o painel nem o filtro de Contatos (D14).

## 2026-12-07 — Fase 2, Tarefa D: liberação manual no Sistema Comercial (plano 005, branch `fase-2-afiliados`)

### Implementado

- **Schema `afiliados`** (migration aditiva `20261207063408_afiliados_liberacao`): `liberacao` (uma por avaliação, índice único; `confirmadaPor`, `confirmadaEm`, `observacao` opcional de até 1.000 caracteres). Nenhuma coluna de login, e-mail ou CPF.
- **Capacidade nova `afiliados.liberar`**, só do CEO (matriz e teste `matriz_de_capacidades_inclui_afiliados_liberar_so_no_ceo`).
- **Porta `SistemaComercial`** com `liberarAfiliado({ avaliacaoId, leadId, contaIds })`; adaptador `SistemaComercialManual` só devolve `{ registrado: true }`, sem rede.
- **Caso de uso `Liberacoes.confirmarLiberacao`**: trava a avaliação, exige `APROVADO_AGUARDANDO_LIBERACAO`, grava a liberação e muda para `LIBERADO` na mesma transação; auditoria `AFILIADO_LIBERADO` só com ids. Motivos novos `LIBERAR_SEM_APROVACAO` e `LIBERACAO_JA_CONFIRMADA` em `MOTIVOS_ERRO` e no catálogo do CRM.
- **Rota** `POST /api/crm/v1/afiliados/avaliacoes/:leadId/liberacao` (`afiliados.liberar`, permissão antes da validação).

### Validado

- TDD: os testes novos falharam antes da implementação (módulo ausente, método indefinido, rota 404, capacidade inexistente, tabela `liberacao` ausente) e passaram depois.
- `liberar_duas_vezes_da_conflito` no PostgreSQL de teste (duas transações reais): uma liberação, uma auditoria, uma chamada à porta.
- `pnpm verificar` verde na concorrência padrão (21 tarefas). API: 555 testes.
- API reiniciada no Docker (`docker compose restart api`): saúde 200, migração aplicada, rota responde 401 sem token.

### Não validado

- Nenhuma tela nesta tarefa; BrowserOS neo não usado. O bloco Avaliação da ficha ainda não mostra a liberação.
- Revisão do `revisor-seguranca` não feita (sem subagentes nesta tarefa).
- Sem integração real com o Sistema Comercial: a automação é a T7.4.

## 2026-12-07 — Fase 2, Tarefa C: entrevista, decisão e direcionamento (plano 005, branch `fase-2-afiliados`)

### Implementado

- **Schema `afiliados`** (migration aditiva `20261207031449_afiliados_decisao`): `entrevista`, `decisao` (enum `TipoDecisao`: APROVAR, RECUSAR, PEDIR_COMPLEMENTO, REABRIR) e `direcionamento` (contas de parceiro da aprovação, sem FK para `catalogo`). Valor novo `AFILIADO_APROVADO` em `notificacoes.TipoAviso`. Nenhuma coluna de CPF.
- **Casos de uso:** `Entrevistas.registrar`, `Decisoes.decidir`, `Reaberturas.reabrir` (motivo obrigatório, auditado) e `Reaberturas.retomar` (volta de `COMPLEMENTO_PEDIDO`). A decisão trava a linha da avaliação (`SELECT … FOR UPDATE`); a segunda decisão recebe `AVALIACAO_JA_DECIDIDA`. `AfiliadoAprovado { avaliacaoId, leadId, contaIds }` vai pelo outbox na mesma transação. A decisão não move a etapa do funil (P1 = A).
- **Contas de parceiro:** leitura pública nova `ContasParceiroAtivas` no `catalogo` (reaproveita `buscarContasPorIds`). A conta não tem estado no catálogo; "ativa" = existe e é PARCEIRO.
- **Avisos:** o `notificacoes` consome `AfiliadoAprovado` e avisa no canal `CRM` o CEO e os gestores de afiliados ativos (`AlcanceDeLeads.gestoresDoLead`). Sem e-mail nem WhatsApp. Texto do sino: "Afiliado aprovado, aguardando liberação".
- **Rotas** (`afiliados.avaliar`): `POST /afiliados/avaliacoes/:leadId/{entrevistas,decisao,reabrir,retomar}`. Motivos novos em `MOTIVOS_ERRO` e no catálogo do CRM: `APROVAR_SEM_FRENTE`, `RECUSAR_SEM_MOTIVO`, `FRENTE_NAO_E_PARCEIRO`, `AVALIACAO_JA_DECIDIDA`, `AVALIACAO_NAO_REABRE`, `AVALIACAO_SEM_COMPLEMENTO`.
- Anotações e motivos ficam só nas tabelas do módulo: auditoria, evento, log e envelope de erro levam só ids e estados.

### Validado

- TDD: `decisao.test.ts`, as rotas HTTP novas e `afiliado-aprovado.test.ts` falharam antes da implementação. `decisao_concorrente_gera_um_evento` (duas transações reais no `crm_teste`) falhou 3 de 3 vezes sem o `FOR UPDATE` e passa com ele.
- `pnpm verificar --concurrency=2` verde (API 537 testes, CRM 120). `pnpm audit --audit-level high` sem alta.

### Não validado

- `pnpm verificar` na concorrência padrão falhou 3 vezes seguidas em 3 testes do CRM (timeout de `findBy` sob carga); a suíte do CRM sozinha passa (120/120). Não houve tela nesta tarefa, nem BrowserOS neo nem revisão do `revisor-seguranca` (sem subagentes).

## 2026-12-06 — Fase 2, Tarefa B: nota automática explicável e regra versionada (plano 005, branch `fase-2-afiliados`)

### Implementado

- **Schema `afiliados`** (migration aditiva `20261207025329_afiliados_nota`): `regra_nota` (uma versão imutável por publicação; índice único parcial `regra_nota_uma_ativa` garante uma regra ativa) e `nota_avaliacao` (grava a versão da regra, o total e as parcelas em JSON validado). Nenhuma coluna de CPF nem de dado pessoal.
- **Nota pura** (`dominio/nota.ts`): `Nota.calcular` gera uma parcela por campo fechado (vendas, segmentos, pagamento, como conheceu) e uma do sinal "morno" (bônus configurado); o total é a soma das parcelas. Valor sem peso vale zero e aparece na parcela. `validarRegraNota` aceita só os valores do contrato do formulário e pontos inteiros de 0 a 100.
- **Regra versionada** (`RegrasNota`): publicar uma versão nova desativa a anterior na mesma transação, sob advisory lock, e grava auditoria (`regra_nota_publicada`, só com a versão). Regra inválida não cria versão.
- **Notas na avaliação**: abrir a avaliação grava a nota quando há regra ativa; `recalcularNota` grava uma nota nova e mantém as anteriores; sem regra ativa responde `CONFLITO` com `NOTA_SEM_REGRA_ATIVA` (a ficha mostra a nota como pendente, na Tarefa D). Cada nota gravada gera a trilha `nota_calculada` (com o requestId; só ids, versão da regra e total), na mesma transação. A ordem das notas é a sequência gerada pelo banco (`sequencia`): a "vigente" é a última gravada, mesmo com o mesmo `calculadaEm`.
- **Leitura pública do `atendimento`**: `LeitorDeLeads.lerDadosAfiliado` devolve só os campos fechados e o sinal "morno", sem nome, contato, cidade ou indicação.
- **Rotas** `/api/crm/v1/afiliados`: `GET /regras-nota/ativa`, `GET /regras-nota`, `POST /regras-nota` (201), `POST /avaliacoes/:leadId/nota` (201). Todas exigem `afiliados.avaliar`.
- **Catálogo**: motivo novo `NOTA_SEM_REGRA_ATIVA` em `MOTIVOS_ERRO` e no catálogo do CRM.
- **Sem regra cadastrada**: nenhuma regra real é gravada; a regra é [PENDENTE]. Os pesos dos testes são EXEMPLO FICTÍCIO e ficam só nos testes.

### Validado

- TDD: `nota.test.ts` (9), `regras-nota.integracao.test.ts` (4, no PostgreSQL de teste, com corrida de publicação) e as rotas HTTP novas falharam antes da implementação.
- `pnpm verificar` verde; `pnpm audit --audit-level high` sem alta (a moderada já existia).

### Não validado

- Validação no BrowserOS neo: esta tarefa não tem tela (a ficha e a configuração da regra são das tarefas C e D).
- Notas e publicações de regra são auditadas (`nota_calculada` e `regra_nota_publicada`), com requestId.

## 2026-12-06 — Fase 2, Tarefa A: módulo `afiliados`, avaliação e critérios (plano 005, branch `fase-2-afiliados`)

### Implementado

- **Schema `afiliados`** (migration aditiva `20261207023520_afiliados_avaliacao`): `avaliacao` (um por lead, índice único em `leadId`, sem FK para o `atendimento`), `transicao_avaliacao` (histórico: quem, quando, de, para), `criterio` (ativo começa em falso no seed) e `marcacao_criterio` (uma por par avaliação/critério). Nenhuma coluna de CPF.
- **Módulo `apps/api/src/modules/afiliados`** (dominio, casos-de-uso, adaptadores, entrada, testes, index): critérios (`Criterios`), avaliação (`Avaliacao`: abrir idempotente, marcar, obter) e seed idempotente dos critérios EXEMPLO FICTÍCIO, desligados. Desativar critério não apaga; a marcação antiga continua legível.
- **Leitura pública do lead** no `atendimento` (`LeitorDeLeads`, exportado pelo index): aplica a mesma visibilidade da ficha e responde `NAO_ENCONTRADO` fora do alcance. O `afiliados` não lê tabelas do `atendimento`.
- **Rotas** `/api/crm/v1/afiliados/*`: criterios (GET, POST, PUT, desativar), avaliacoes (POST, GET por lead, PUT de marcação). Quem não tem `afiliados.avaliar` recebe `SEM_PERMISSAO` antes da validação.
- **Motivos novos** `AVALIACAO_SO_PARA_AFILIADO`, `CRITERIO_INATIVO`, `AVALIACAO_ENCERRADA`, com mensagem no catálogo do CRM.
- **Seed** `semear-criterios` (CLI e passo do `docker/dev/iniciar.sh`), só fora de produção.

### Validado

- `pnpm verificar` verde: 473 testes da API (incluindo os de integração em `crm_teste`), lint, typecheck, build e `check:bundle`.
- `pnpm audit --audit-level high` sem falha; há 1 vulnerabilidade moderada, sem dependência nova nesta tarefa.
- Testes: `afiliados/criterios`, `afiliados/avaliacao`, `afiliados/repositorio-afiliados.integracao` e o teste de arquitetura `modulo_afiliados_respeita_dependencias`.

### Não validado

- Validação no BrowserOS neo: não há tela nesta tarefa (a ficha e a aba de critérios são das Tarefas B e D).
- Revisão do `revisor-seguranca` não foi feita nesta sessão (sem subagentes); fica para a revisão do branch.
- A rota HTTP de afiliados não tem teste próprio de contrato; a cobertura é pelos casos de uso e pelo helper HTTP.
- Os testes foram escritos logo depois da implementação, sem a etapa de ver cada um falhar antes.

## 2026-12-06 — Quadro com arrastar e soltar + decisões de fechamento (branch `ui-shadcn`)

### Implementado

- **Quadro do funil:** o cartão pode ser arrastado entre colunas, como no Trello. Usa a dependência nova `@dnd-kit/core` 6.3.1, escolhida por ser leve, ter suporte a toque e anúncios para leitor de tela, e não exigir reordenação no servidor.
  - Etapa comum e Ganho movem direto, com o toast "Etapa alterada.". Perdido e reabrir abrem a folha de motivo ou próxima ação.
  - O cartão aparece no destino antes da resposta do servidor, a coluna de destino fica destacada e a cópia arrastada vem levemente inclinada (sem animação com `prefers-reduced-motion`).
  - Só quem tem `leads.trabalhar` arrasta. Pelo teclado, continua o menu "Mover para…".
  - Regra única de destino: `decidirMovimento` (quadro-funil.tsx).
- **M4 (DEFINIDO pelo usuário):** o detalhe de Empresas não devolve `campanhas`, `chavesAtivas` nem `nivelPortal` ao gestor de afiliados. Teste `gestor_afiliados_nao_ve_operacao_do_parceiro`.
- **Decisões do usuário:** P1–P8 do plano 005 aceitas como recomendado; a coluna Ativo/Passivo fica em Configuração › Ofertas (tela interna).

### Validado

- `pnpm verificar` verde (21 tarefas), com os novos testes `soltar_na_mesma_coluna_nao_faz_nada`, `etapa_comum_e_ganho_movem_direto` e `perdido_e_reabrir_pedem_a_folha`.
- BrowserOS neo (CEO, ~1280 px, Docker local): arrastei o lead EXEMPLO FICTÍCIO de Novo para Em contato, com o toast "Etapa alterada." e o lead na coluna nova, e de volta para Novo (contagem final Novo 1, outras 0).

### Não validado

- O arrasto por toque (só mouse foi testado) e soltar em Perdido pela folha (a coluna estava fora da área visível).
- O destaque da coluna e a cópia inclinada durante o arrasto, que não foram capturados em tela.
- (Feito depois, no BrowserOS neo com emulação de 390 e 1440 px.) Quadro e Painel sem rolagem horizontal da página: `scrollWidth` igual à largura nas duas medidas, e o aviso "Role para ver mais etapas." aparece. O quadro empurrava a página para os lados porque os textos `sr-only` das colunas escapavam do trilho; corrigido com `relative` no trilho.

## 2026-12-06 — Plano 004, fechamento: revisões e correções finais (branch `ui-shadcn`)

Fontes: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/final-review.md` (Opus), `security-review.md`, revisão de marca do `guardiao-da-marca` e `final-fixes-report.md`.

### Implementado

- Revisão final (Opus): 0 Critical e 0 Important de código; 17 Minors. Revisão de segurança: 0 Critical e 0 Important; 5 Minors (M4, a visibilidade do gestor de afiliados em Empresas, depende de decisão). `pnpm audit --audit-level high`: 0 (só a moderada pré-existente do Clerk). Revisão de marca: pronto com ressalvas (4 médios e 13 menores, todos de copy, acessibilidade ou comentário).
- Correções (commits 07394c1, d6232cb, a1b4b29, 885141b):
  - `useAcao` removido (código morto); os testes migraram para `useExecutar`;
  - textos: "<Jornada>: leads abertos" com legenda de "Afiliados interessados", "Seu perfil não acessa esta área. Use o menu para voltar.", envio repetido e landing repetida sem jargão, "Prazo vencido", "Rádio 88 FM" na ficha, "Sem responsável", "(3 leads medidos)", dicas do painel sem nomes internos;
  - Painel: a tabela "Funil por jornada" deixa de cortar (`min-w-0`); Quadro: aviso "Role para ver mais etapas." quando há colunas fora da área visível, e a contagem fica em texto `sr-only`;
  - ficha: o responsável segue a regra única `rotuloDoResponsavel` (nome só para quem gerencia usuários);
  - busca de contatos por e-mail sem diferenciar maiúsculas; foco visível e alvo de 44 px nos links da ficha da empresa.
- Sem dependência nova.

### Validado

- `pnpm verificar` verde (21 tarefas: contracts 12, kernel 7, ui 30, crm 117, api 452 testes).

### Não validado

- As correções desta rodada não foram vistas no BrowserOS neo. Em todo o plano 004 também ficaram sem validação: 390 e 1440 px, navegação real por Tab, console e toasts com erro forçado.
- Ficaram para decisão: a coluna Aquisição Ativa/Passiva em Configuração › Ofertas (tela interna), o termo "chave de formulário", os rótulos crus das respostas de COMPRADOR_PARCEIRO e o M4 da segurança. Os Minors não corrigidos, com o motivo, estão em `final-fixes-report.md`.

## 2026-12-06 — Plano 004, Tarefa H: empresas do portfólio (branch `ui-shadcn`)

Fonte: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-H-brief.md` (Tarefa H, D9, D10, ruling R4). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-H-report.md`.

### Implementado

- Banco (migration aditiva `20261206120000_empresas_codigo_frente`): `catalogo.conta."codigoFrente"` (varchar 20, único, nulo, CHECK com `radio`, `canella`, `avenos`, `free`, `bravite`). O nome segue a convenção das colunas do schema (camelCase), não `codigo_frente`. Nenhum código foi pré-preenchido: o seed não muda; o CEO liga em Configuração › Contas. Visão `painel.resumo_conta` (uma linha por conta: nomes de ofertas e campanhas, chaves ativas, leads abertos por jornada e afiliados interessados). Aplicada no Compose local (`crm_dev`) com `docker compose restart api`.
- API: `GET /api/crm/v1/painel/empresas` e `/painel/empresas/:id`, módulo `painel` (`casos-de-uso/empresas.ts`, `adaptadores/leitor-empresas-prisma.ts`). Escopo: CEO tudo; gestor de afiliados com `AFILIADO`; gestor de parceiro só a carteira (fora dela, 404); atendente e quem não vê o painel, 403. `afiliadosInteressados` só para CEO e gestor de afiliados.
- Conta: `codigoFrente` no contrato (`respostaConta`, criar e alterar) e no domínio. Só conta `PARCEIRO` tem frente. Frente em uso por outra conta responde `CONFLITO` com `CODIGO_FRENTE_EM_USO` (mensagem no catálogo do CRM).
- Busca de contatos (Tarefa G) ganhou o flag opcional `incluirQueroIndicar`, válido só com `frente`, padrão desligado (a Tarefa G não muda). A aba Afiliados de Empresas usa `frente` + `incluirQueroIndicar`: "frente ou Quero indicar", como pede o brief.
- CRM: rotas `/empresas` e `/empresas/:id` (lazy, `painel.ver`, ruling R4), item "Empresas" no grupo Relacionamento com trilha. Páginas `paginas/relacionamento/empresas.tsx` e `empresa-detalhe.tsx`, componente `componentes/cartao-empresa.tsx`. Cartões com o nome, o tipo, a frente e as ofertas; leads abertos por jornada separados, sem total. Ficha com abas: Visão geral; Compradores; Afiliados (com "Aprovados para esta empresa" em estado vazio citando a Fase 2); Empresas clientes (só conta INTERNA). As abas seguem o que a API devolve, e nenhuma aba chama a API de uma jornada fora do escopo. Conta sem frente explica como ligar em Configuração › Contas. Configuração › Contas ganhou o campo "Frente da Renda Mosaico".
- Sem dependência nova. Sem logo de parceiro (nomes tipográficos).

### Validado por testes

- API memória (`apps/api/test/painel/empresas.test.ts`): `afiliados_so_para_ceo_e_gestor_afiliados`, `resumo_respeita_carteira_do_gestor_parceiro`, `empresa_fora_da_carteira_da_404`, `codigo_frente_unico` (HTTP: duplicada dá 409 com o motivo, frente fora da lista dá 400, frente em conta interna dá 400).
- API integração PostgreSQL (`apps/api/test/painel/empresas.integracao.test.ts`): `resumo_respeita_carteira_do_gestor_parceiro`, `afiliados_so_para_ceo_e_gestor_afiliados` (contagens reais de afiliados por frente ou "Quero indicar"), `visao_sem_dado_pessoal` (colunas exatas da visão) e `codigo_frente_unico` (índice único e CHECK no banco).
- API contatos (`apps/api/test/contatos.test.ts`): `frente_inclui_quero_indicar_so_com_o_flag`.
- CRM (`apps/crm/test/empresas.test.tsx`): `aba_afiliados_ausente_para_gestor_parceiro`, `aprovados_mostra_estado_vazio_da_fase_2`, `conta_sem_codigo_frente_explica_como_ligar`, `cartoes_nao_somam_jornadas`.
- Testes atualizados por causa do menu e do campo novo: `barra-lateral.test.tsx`, `telas-configuracao.test.tsx`, `catalogo/rotas-catalogo.test.ts`, `catalogo/repositorio-catalogo.integracao.test.ts`.
- `pnpm verificar` verde (21 tarefas, incluindo lint, typecheck, testes, build e `check:bundle`).

### Não validado

- Validação no BrowserOS neo (1280, 1440 e 390 px): não feita. As telas foram checadas só no jsdom. A rota viva foi checada apenas quanto à guarda de autenticação (sem token, 401).
- Revisão do `guardiao-da-marca` e do `revisor-seguranca`: não feita (o implementador não despacha subagentes).
- Teste de corrida real entre duas gravações de frente na mesma conta: o banco garante a unicidade, mas a mensagem da corrida perdedora cai no motivo de nome repetido (`CONTA_NOME_REPETIDO`), porque a porta não distingue a coluna do conflito.
- Lista de "Quero indicar" sem o flag: a busca de contatos sem `incluirQueroIndicar` continua só pela frente confirmada.

## 2026-12-06 — Plano 004, Tarefa G: contatos por jornada (branch `ui-shadcn`)

Fonte: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-G-brief.md` (Tarefa G, D7, D8). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-G-report.md`.

### Implementado

- API: `POST /api/crm/v1/atendimento/contatos/busca` (`apps/api/src/modules/atendimento/casos-de-uso/buscar-contatos.ts`, rota em `entrada/rotas-trabalho.ts`). A busca (nome, e-mail ou telefone, 2 a 80 caracteres aparados) vai no corpo; o filtro roda no banco (`RepositorioTrabalhoPrisma.buscarContatos`). Usa a mesma visibilidade da fila (`visibilidadeDe` + `ondeVisivel`). Página fixa de 20 contatos; a lista não traz telefone nem e-mail.
- Regra de jornada (D10): gestor de afiliados só `AFILIADO`; gestor de parceiro só `COMPRADOR_PARCEIRO`, nas contas da carteira; outra jornada responde 403 (`SEM_PERMISSAO`). Erro de busca fora do tamanho sai em `VALIDACAO` com `detalhes.campo = "busca"`. Sem motivo novo em `MOTIVOS_ERRO`: a rota não tem `CONFLITO`.
- Contrato: `packages/contracts/src/contatos.ts` (`consultaContatos`, `respostaContatos`, `itemContato`).
- Porta `NomesDoCatalogo.nomes` ganhou `ofertas` (opcional; a fila de leads não pede). Nomes de conta e oferta vêm do catálogo; responsável vem do `acesso`; origem é a atribuição de mídia mais recente da `captacao`, pela porta de leitura.
- CRM: tela `paginas/relacionamento/contatos.tsx` (rota `/contatos`, lazy, `leads.ver`), `api/contatos.ts` (`useContatos`, POST). Abas por jornada conforme o escopo do perfil (CEO e atendente veem as três; o atendente recebe só o que a API devolve para as filas dele). Busca com espera de 300 ms em estado local (fora da URL). Filtros facetados (etapa, conta, responsável e, em Afiliados, frente) na URL via `useTabelaNaUrl`. Lista em `TabelaDados` com `Iniciais`, `BadgeEtapa`, responsável e "última atividade há X" (`tempoRelativo`, `Intl.RelativeTimeFormat` pt-BR). Clique no nome abre `/leads/:id`.
- Menu: item "Contatos" no grupo "Relacionamento" (`app/navegacao.ts`, capacidade `leads.ver`); `trilhaDe("/contatos")` coberta.
- Testes atualizados por causa do menu: `barra-lateral.test.tsx` e `telas-configuracao.test.tsx` agora esperam o grupo Relacionamento e o item Contatos para CEO e atendente.

### Validado por testes

- API (`apps/api/test/contatos.test.ts`, memória): `busca_respeita_o_escopo_do_perfil`, `jornadas_nao_se_misturam_na_resposta`, `busca_nao_aparece_no_log`, `busca_curta_ou_longa_e_recusada`, `gestor_parceiro_nao_consulta_jornada_afiliado`. Todos passam.
- API integração PostgreSQL (`apps/api/test/atendimento/contatos.integracao.test.ts`, `crm_teste`): filtro por nome, e-mail e telefone no banco, jornada separada e recorte de visibilidade por conta. Passam.
- CRM (`apps/crm/test/contatos.test.tsx`): `busca_vai_no_corpo_e_nao_na_url`, `aba_so_das_jornadas_do_perfil`, `nome_ausente_ou_longo_nao_quebra_a_linha`. Passam.
- `pnpm verificar` verde (21 tarefas, incluindo lint, typecheck, testes, build e `check:bundle`). Dependency-cruiser sem violações nos 221 módulos da API.
- Nenhuma dependência nova.

### Não validado

- Validação no BrowserOS neo (1280, 1440 e 390 px): não feita. A tela e o foco reais, a espera de 300 ms no navegador e o truncamento visual do nome longo só foram checados no jsdom.
- Revisão do `revisor-seguranca` e do `guardiao-da-marca`: não feita nesta rodada (o implementador não despacha subagentes).
- Skill `web-design-guidelines` nos arquivos da tela: não rodada.

### Pontos para decisão

- O campo `responsavel` (nome) vai para atendentes. A fila mostra "Outra pessoa" a quem não gerencia usuários; aqui o nome do colega aparece. Decidir se a lista deve esconder o nome para atendentes.
- A ordenação da lista é por criação do lead (mais novo primeiro). A coluna mostra a última atividade (movimento, nota ou criação), mas a ordem não usa esse valor.
- A origem de cada contato faz uma consulta à `captacao` por linha (limite de 20 por página).
- Para atendentes, as abas mostram as três jornadas; a API só devolve os leads das filas dele.

## 2026-12-06 — Plano 004, Tarefa F: fila em Lista/Quadro, ficha no novo layout e limpeza R3 (branch `ui-shadcn`)

Fonte: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-F-brief.md` (Tarefa F, D2, D4, D5, D6, D11, D14). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-F-report.md`.

### Implementado

- Fila de leads (`paginas/operacao/fila-leads.tsx`) com alternância Lista/Quadro sincronizada na URL (`?modo=lista|quadro`, sem dado pessoal). A Lista usa `TabelaDados` com paginação em `pagina` na URL. Filtros de conta, campanha, nicho, etapa (só na lista), responsável e marcadores continuam como estavam. Na fila reserva, só a lista.
- Quadro (`paginas/operacao/quadro-funil.tsx`): uma coluna por etapa, na ordem que a API devolve as etapas do funil; o funil é escolhido pelo parâmetro `funil` na URL. Cada coluna consulta a sua etapa (até 50 cartões; o total vem da contagem do servidor). Sem arrastar (D11): o cartão tem o menu "Mover para…". Movimento comum vai direto (toast); Perdido pede o motivo e reabrir lead encerrado pede a próxima ação, numa folha (mesmas regras do servidor; a validação da próxima ação é a de `acoes-lead.tsx`).
- `componentes/iniciais.tsx`: `Iniciais` (fallback "?", decorativo com `aria-hidden`).
- `BadgeEtapa` (`packages/ui`) ganha `categoria`, com ícone Lucide por `categoriaBase` (Novo, Em andamento, Ganho, Perdido), além da cor.
- Ficha do lead (`paginas/operacao/ficha-lead.tsx`) no layout do Atomic CRM: cabeçalho com iniciais, nome, jornada, etapa, responsável; coluna principal com próxima ação, nova nota e linha do tempo; coluna lateral com contato, dados da jornada, etapa, origem e UTM, e relacionados. As regras de `acoes-lead.tsx` não mudaram (concluir exige próxima ação).
- `paginas/operacao/nomes-da-fila.ts`: nomes de conta, campanha, etapa e responsável compartilhados por fila e quadro.
- Botões e campos de `acoes-lead`, `sem-acesso`, `casca` e `estado-erro` passam para `Button` e `componentes/campos.tsx` (Label + Input; seletor nativo).
- R3: removidos `componentes/paginacao.tsx` (CRM), `packages/ui/src/componentes/{botao,painel-lateral,tabela,campo,campo-filtro}.tsx` e os exports correspondentes do index. `painel.tsx` migrou para `Table` e `componentes/campos.tsx`. Os testes de `packages/ui` dos componentes removidos saíram (`botao.test.tsx`, `campo.test.tsx`, blocos `Tabela`, `CampoFiltro` e `PainelLateral` de `componentes.test.tsx`); os campos foram portados para `apps/crm/test/campos.test.tsx`, e a cobertura de botão está em `primitivos.test.tsx`.
- Sem dependências novas.

### Validado

- Testes novos: `apps/crm/test/quadro-funil.test.tsx` (5: `quadro_agrupa_por_etapa_na_ordem_do_funil`, `mover_para_perdido_pede_motivo`, `cartao_sem_nome_mostra_iniciais_de_fallback`, `etapa_tem_rotulo_e_icone_alem_da_cor`, `alternancia_lista_quadro_fica_na_url`) e `apps/crm/test/ficha-lead.test.tsx` (1: `ficha_mantem_regra_de_concluir_com_proxima_acao`; passou já antes da mudança, como guarda da regra).
- `apps/crm/test`: 102 testes verdes (eram 94; os existentes sem alteração de expectativa, exceto o rótulo do cartão sem nome, que é de teste novo). `packages/ui`: 30 verdes.
- `pnpm verificar`: 21/21 tarefas verdes (lint, typecheck, test, build, check:bundle).

### Não validado

- **Navegador (BrowserOS neo)**: layout do quadro em 1280/1440 px e rolagem horizontal das colunas, em 390 px; menu "Mover para…" e folha com teclado e ponteiro reais; cartões com nome muito longo; revisão do `guardiao-da-marca` e do `web-design-guidelines`.

### Pendências e preocupações

- O cartão mostra conta e campanha. A API expõe só `ofertaId` no lead e não devolve o nome da oferta em `rotulos-da-fila`; por isso não há nome de oferta no cartão.
- A ordem das colunas segue a ordem em que `/atendimento/rotulos-da-fila` devolve as etapas. A rota `/atendimento/funis/:id` exige `funis.configurar`, e o atendente não a consegue usar. Se a API não devolver as etapas ordenadas, o quadro sai fora de ordem; o correto é incluir `ordem` em `rotulos-da-fila` (mudança de backend, fora desta tarefa).
- Com mais de 50 leads numa etapa, o quadro mostra 50 e aponta a Lista.
- Log já existente, fora desta tarefa: `aoConcluir falhou` (`erros/usar-acao.ts`) aparece no console dos testes.

## 2026-12-06 — Plano 004, Tarefa E: tabelas no padrão Shadcn Admin e telas de configuração (branch `ui-shadcn`)

Fonte: `plans/plan-004-refatoracao-ui-shadcn.md` (Tarefa E, D8). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-E-report.md`.

### Implementado

- `apps/crm/src/componentes/tabela-dados/`: `TabelaDados<T>` sobre TanStack Table 9.3.1 (tabela semântica com legenda, cabeçalhos `scope="col"`), barra de ferramentas (busca local opcional, filtros facetados em DropdownMenu, "Limpar filtros", ação principal à direita), paginação no servidor, ações da linha num menu "⋯" com rótulo "Ações de <item>", estado vazio com a ação principal (e "Limpar filtros" quando o vazio vem do filtro), texto longo truncado com `title`, números em `tabular-nums` e códigos em Geist Mono.
- `useTabelaNaUrl`: filtros e página na URL (`useSearchParams`), aceitando só UUID ou valor fixo da lista de opções (o resto é ignorado). A busca por texto livre nunca vai para a URL (D8): fica em estado local.
- Telas migradas: Contas, Ofertas, Campanhas, Nichos, Landings e Chaves (`PaginaCatalogo`), Filas, Funis, Usuários e Minhas tarefas usam `TabelaDados`; criar e editar abrem em painel lateral (Sheet, `componentes/painel-formulario.tsx`); filtros por API existente (`tipo` da conta, `contaId`, `ofertaId`, `campanhaId`, `estado` da chave) ficam na URL. Detalhe do funil (etapas com menu de ações e Sheet), detalhe da fila, grade de horário e seleção múltipla (Checkbox shadcn) trocaram `Botao`/`Campo*`/`Tabela`/`PainelLateral` pelos primitivos shadcn. `componentes/campos.tsx` (Label + Input do shadcn; seletor nativo com a pele do Input). `useLista` aceita um filtro opcional. Rotas e regras de negócio sem mudança.
- Mantidos (R3): `componentes/paginacao.tsx` antigo (ainda usado por `fila-leads.tsx`, Tarefa F) e os componentes antigos de `packages/ui`.
- Sem dependências novas.

### Validado

- Testes jsdom: `apps/crm/test/tabela-dados.test.tsx` (8, incluindo os 5 nomeados do plano), `telas-configuracao.test.tsx` (12; ajustados ao menu da linha e ao painel, mais filtro da URL até a API e edição em Sheet) e `telas-operacao.test.tsx` (8; Minhas tarefas em tabela com página na URL). `pnpm verificar` verde na primeira execução (21/21).

### Não validado

- **Navegador (BrowserOS neo)**: layout das tabelas e dos painéis em 1280/1440/390 px, menus e Sheet com teclado e ponteiro reais, foco ao fechar o Sheet, e a revisão do `guardiao-da-marca`.
- O aviso de bundle acima de 800 kB continua (pedaço `index` com 1.270 kB, gzip 371 kB; era 1.131 kB antes do plano 004).

## 2026-12-06 — Plano 004, Tarefa D: casca com sidebar shadcn (branch `ui-shadcn`)

Fonte: `plans/plan-004-refatoracao-ui-shadcn.md` (Tarefa D). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-D-report.md`.

### Implementado

- Sidebar shadcn recolhível (só ícones, com tooltip e `aria-label`), Sheet no celular, grupos Visão geral, Operação, Relacionamento (vazio por ora, some do menu) e Configuração; cabeçalho com o símbolo oficial `mosaico-icon_bg.svg` e "CRM Operação".
- Cabeçalho da página: botão de recolher (`aria-expanded`), breadcrumb (`trilhaDe`, com teste que percorre todas as rotas de `rotas.tsx`), sino de avisos e menu do perfil (nome, perfil, disponibilidade, Sair). A disponibilidade só é consultada quando o menu abre e só para quem tem `leads.trabalhar`.
- Link "Pular para o conteúdo" como primeiro foco; item ativo por `aria-current` (fonte única); estado recolhido guardado só como `true`/`false`. `menu-lateral.tsx` removido.
- Sem dependências novas.

### Validado

- Testes de unidade/jsdom (`apps/crm/test/barra-lateral.test.tsx`, `casca.test.tsx`) e `pnpm verificar`. `import.meta.env.DEV` do Button conferido no servidor Vite (transformRequest), no Vitest e no build.

### Não validado

- **Navegador (BrowserOS neo)**: layout em 1280/1440/390 px, tooltips reais, Tab real até o link de pular, contraste do contador do sino e a revisão do `guardiao-da-marca` seguem pendentes.

## 2026-12-06 — Plano 004, Tarefa C2: telas com mensagens amistosas, toasts e confirmação (branch `ui-shadcn`)

Fonte: `plans/plan-004-refatoracao-ui-shadcn.md` (Tarefa C, D5, D6). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-C2-report.md`.

### Implementado

- Todas as telas de configuração e de operação deixaram `erro-legivel.tsx` (removido): erro de formulário vira `AlertaFormulario` (Alert inline, texto do catálogo, campo pelo rótulo); resultado de ação vira toast (`useExecutar`/`useAcao`, um toast por ação, clique duplo ignorado); falha ao carregar vira `AlertaCarregamento` com "Tentar de novo" (via `EstadoDaConsulta`); `window.confirm` virou `AlertDialog` (`ConfirmarExclusao`). O `Toaster` está montado no `App`.
- `ErroApi.message` não carrega mais o texto do servidor. O teste `nenhuma_tela_exibe_a_mensagem_do_servidor` falha se uma tela em `paginas/` ou `componentes/` ler `.message`/`.mensagem` ou voltar a usar `confirm`.
- Layout não mudou (D/E/F redesenham). Sem dependências novas.

### Não validado

- Validação no navegador (BrowserOS neo) fica para a Tarefa D; os toasts foram testados em jsdom.

## 2026-12-06 — Plano 004, Tarefa B, rodada 1 de correção

- `tw-animate-css` 1.4.0 (exato): utilitário CSS do shadcn para Tailwind 4 (`animate-in/out`, `fade`, `zoom`, `slide`), só CSS, sem JS no bundle; importado em `packages/ui/src/estilos/base.css`. As animações dos primitivos ficam sob `motion-safe:` (sem animação com `prefers-reduced-motion`). Decisão do controlador.
- Campo inválido: `aria-invalid:focus-visible:ring-destructive` (anel cheio) em Input, Textarea, Select, Checkbox e Badge.
- Testes de `packages/ui` com `matchMedia` simulado; Sidebar testada (desktop, atalho Ctrl/Cmd+B, ignorado em campo de texto, mobile como Sheet). `Button` agora usa `import.meta.env.DEV` e é montado num teste do `apps/crm`.
- `Button`: props não sobrescrevem `aria-busy`, `aria-disabled` e `onClick` durante `carregando`; aviso de ícone não dispara com texto ou `sr-only` no filho. `toast` cru deixou de ser exportado (`avisar.fechar`). Limitação de `asChild` documentada no código.

## 2026-12-06 — Plano 004, Tarefa B: primitivos shadcn (Radix) em `packages/ui` (branch `ui-shadcn`)

Fonte: `plans/plan-004-refatoracao-ui-shadcn.md` (Tarefa B, D4; rulings R3 e R6). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-B-report.md`.

### Implementado

- 22 primitivos gerados pela CLI do shadcn (`shadcn@latest add`, variante Radix) em `packages/ui/src/componentes/ui/` e revisados: Button, Sheet, Alert, AlertDialog, Sonner (`Toaster`), Input, Label, Select, Textarea, Checkbox, Badge, Card, Avatar, Tabs, DropdownMenu, Popover, Tooltip, Separator, Skeleton, Table, Sidebar, Breadcrumb; hook `useIsMobile` em `src/hooks/`. Exportados em `src/index.ts` com os nomes originais. `command` ficou de fora (YAGNI).
- Ajustes sobre o gerado: imports relativos (sem `@/`), sem `dark:` (D12), foco `ring-2 ring-ring ring-offset-2`, sem `transition-all`, animações sob `motion-safe:`, overlay `bg-grafite/50`, textos em português, `link` em `text-foreground` (laranja como texto não passa AA), sem cookie na Sidebar.
- `Button`: `carregando` (spinner Lucide, `aria-busy`, `aria-disabled`, ignora cliques e submit), aviso em dev para `size="icon"` sem `aria-label`/`title`, alvo de toque de 44 px em `pointer: coarse` (R6; desktop segue em `h-9`).
- `Toaster` (Sonner): `top-right`, `closeButton`, sem `richColors`, região `aria-live="polite"`; `avisar.sucesso/erro/info/aviso` (4 s e 8 s). **Não montado no app** (Tarefa D).
- `Alert` ganhou as variantes `success`, `warning` e `info` (tokens funcionais).
- Coexistência: `Botao`, `PainelLateral`, `Tabela`, `Campo*` e estados continuam (R3); nenhuma tela mudou.

### Dependências novas (justificativa)

- `sonner` 2.0.8 (exato): toasts do plano (D6), acessíveis, sem dependência de tema. A CLI também tentou instalar `cn` e `next-themes`; ambos **removidos** (`cn` vinha de um alias errado; `next-themes` só serve ao tema escuro, fora de escopo).
- Nenhum pacote `@radix-ui` novo (tudo vem do `radix-ui` 1.8.1) e sem `cmdk`. `tw-animate-css` foi adicionado depois (linha acima; corrigido na revisão final de 06/12/2026: está em `packages/ui/package.json` e importado em `base.css`).

### Validado

- `pnpm verificar`: 21 de 21 tarefas. Testes de `packages/ui`: 32 (7 novos em `test/primitivos.test.tsx`).
- `docker compose restart crm` feito.

### NÃO validado

- Nada renderizado em navegador real (nenhum primitivo está montado no app); Sidebar e Select não têm teste de interação; as animações dos primitivos não foram vistas em navegador real (o `tw-animate-css` está instalado, ver acima).

## 2026-12-06 — Plano 004, Tarefa A: fonte Geist, ícones Lucide e tokens shadcn (branch `ui-shadcn`)

Fonte: `plans/plan-004-refatoracao-ui-shadcn.md` (Tarefa A, decisões D1 e D2, DEFINIDAS pelo usuário em 06/12/2026, só no CRM). Relatório: `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/task-A-report.md`.

### Implementado

- **Tokens shadcn** em `packages/ui/src/estilos/tokens.css`: `--background`, `--primary` (`#F25017`), `--ring`, `--sidebar-*`, `--chart-1..5` etc., todos por `var()` para os `--cor-*` (fonte única), expostos pelo `@theme inline`. Teste `tokens_shadcn_apontam_para_a_marca` escrito antes (falhou), agora verde.
- **Fonte Geist e Geist Mono** auto-hospedadas (`@fontsource-variable`); Work Sans (TTF e OFL) removida do `packages/ui`. `--fonte-sans` e `--fonte-mono`; `font-sans` e `font-mono` no Tailwind.
- **Ícones Lucide** no lugar do Phosphor em `apps/crm` e `packages/ui` (wrapper `Icone` tipado com `LucideIcon`); `@phosphor-icons/react` removido dos dois `package.json`. Regra do ESLint invertida (barra Phosphor).
- `packages/ui/components.json` (estilo `new-york`, Radix, `iconLibrary: "lucide"`, alias `@/*` em `src`).
- Script `apps/crm/scripts/verificar-bundle.mjs` (rótulo `bundle_sem_phosphor_e_sem_work_sans`), scripts `verificar-bundle` e `check:bundle` no `apps/crm` e tarefa `check:bundle` no `turbo.json` (depende de `build`). Não é teste do Vitest (ruling R5).
- Docs: `AGENTS.md`, `docs/02`, `03`, `04`, `05`, `README`, `adr-001`, `spec` (nota), agentes `frontend-crm`.

### Dependências novas (justificativa)

- `lucide-react` 1.88.0: ícones do shadcn/ui e do Atomic CRM (D2); `@phosphor-icons/react` saiu.
- `@fontsource-variable/geist` e `@fontsource-variable/geist-mono` 5.3.1: Geist auto-hospedada, licença OFL, sem CDN (D1); a Work Sans saiu do CRM.

### Validado

- `pnpm turbo run lint typecheck test build check:bundle --force`: 21 de 21 tarefas. Testes: api 422, crm 45, ui 25, contracts 12, kernel 7. `check:bundle` OK (5 `.woff2` Geist, 6 Geist Mono; sem `phosphor` nem `WorkSans`); o script falha de verdade num `dist` com `phosphor` (conferido à mão).

### NÃO validado

- Nenhuma conferência visual no navegador (a revisão das telas com a nova fonte e os ícones fica para as tarefas de tela e para o `qa` no BrowserOS neo).
- A CLI do shadcn não foi executada (o `components.json` só foi escrito).

## 2026-12-06 — Rodada única de correções da revisão final do branch `fase-1-captura-fila`

Fonte: `.superpowers/sdd/plan-003-fase-1-captura-fila/final-review.md`; relatório em `final-fix-report.md`. Quatro commits temáticos, com teste vermelho antes da correção.

### Implementado

- **I1 (M5):** `ObterUsuarioAtual` procura o convidado pelo e-mail antes de travar a administração e só trava (e reconfere sob a trava) quando existe um `CONVIDADO`. O `IdentidadeClerk` lembra o e-mail verificado por 60 s (em memória, até 500 usuários), então quem não tem convite não custa uma chamada ao Clerk por requisição. M5 fechado em `docs/pendencias.md`.
- **I2:** token sem `exp` válido é recusado (`SEM_SESSAO`); `expiraEm` virou obrigatório na porta `Identidade` e no servidor do tempo real, que fecha a conexão (`SESSAO_INVALIDA`) se a expiração vier vazia.
- **I3:** o balde por IP e por chave da porta pública é HMAC-SHA256 com `CRM_LIMITE_SEGREDO` (32+ caracteres, obrigatório em produção no boot real; em desenvolvimento e teste, valor fixo no código). A limpeza por contagem de envios saiu; entrou a tarefa periódica do worker `captacao.limites.limpar` (a cada 10 min) que apaga os baldes vencidos há mais de uma janela. `docs/09` e `docs/11` corrigidos. **Ação do usuário:** acrescentar o nome `CRM_LIMITE_SEGREDO` ao `.env.example` (bloqueado para agentes).
- **I4 (DEFINIDO pelo controlador):** a carteira do gestor de parceiro só aceita contas de PARCEIRO existentes. Regra única `validarCarteira` (porta `VerificadorDeContas.conferirCarteira`, uma consulta `IN` via `buscarContasPorIds` no catálogo) no convite, na troca de perfil e em `PATCH /usuarios/:id/contas`; a troca de perfil audita as contas; a tela de usuários só oferece contas de parceiro e limpa contas antigas que não são de parceiro ao salvar.
- **m1:** telefone com zero de tronco ("(021) 99999-9999") normaliza para a mesma forma de "(21) 99999-9999" (contrato público e `normalizarTelefone`), mantendo a D6.
- **m2:** o verificador de prazos segue um cursor `(vencimento, id)` guardado na instância e recomeça ao chegar ao fim; tarefas que falham sempre não bloqueiam as demais.
- **m8:** `docs/09` atualizado (limites de corpo 100 kB / 16 kB e paginação máxima de 50, IP/HMAC, `exp`, telefone, carteira). Minors não tratados viraram a seção 12 de `docs/pendencias.md`.

### Validado (06/12/2026, no host, contra o `db` do Compose)

- `pnpm turbo run lint typecheck test build --force`: 20 de 20 tarefas, 0 em cache. Testes: api 422 (47 arquivos), crm 45 (9), ui 24 (6), contracts 12 (4), kernel 7 (1).
- `pnpm audit --audit-level high`: sem alta; 1 moderada (a mesma já registrada).
- Testes de integração novos contra o PostgreSQL: `limparVencidos`, cursor de `vencidasSemAlerta`, `buscarContasPorIds`.

### NÃO validado

- Nenhum teste em navegador nesta rodada (a única mudança de tela é o filtro da carteira, coberto por teste de componente).
- Container `api`/`worker` não foi reiniciado; a tarefa `captacao.limites.limpar` não foi vista rodando no pg-boss real (só o teste com executor falso e a consulta no banco).
- O cache de 60 s do e-mail do Clerk não foi exercitado contra o Clerk real.

## 2026-12-04 — Fase 1 (Captura + fila): implementada e documentada (Tarefa L, fechamento)

Branch `fase-1-captura-fila` (base `1be3460`, sobre a `main` `23816a4`). Plano: `plans/plan-003-fase-1-captura-fila.md`. Estado: **implementada, aguardando a revisão final do branch (Opus), uma rodada de correções e o push/PR com autorização.** Nada foi publicado. Detalhe de cada tarefa nas entradas abaixo (Tarefas A a K); ledger e relatórios em `.superpowers/sdd/plan-003-fase-1-captura-fila/`.

### Implementado

- **Ambiente (A):** `db`, `api`, `worker` e `crm` no Compose `crm-operacao-mosaico`, só em `127.0.0.1`, com recarga automática; fila pg-boss (verificador de prazos a cada minuto).
- **Catálogo e chaves (B):** conta, oferta, campanha, nicho, landing (sem publicar) e chaves de formulário, com seed (6 chaves de EMPRESA e 1 de AFILIADO, inativas até haver fila com responsável).
- **Atendimento (C, D, E, G):** filas, carteiras, disponibilidade e horários (sem valor de fábrica); funis e etapas; lead com tabelas por jornada; rodízio, reserva do CEO, tarefa inicial e prazos em horário útil; tarefas com próxima ação obrigatória, linha do tempo, notas, fila de leads com filtros e "minhas tarefas".
- **Porta pública (F):** `POST /api/publico/v1/leads` com chave, idempotência, dedupe por telefone ou e-mail, atribuição, anti-robô de teste, aceite D13 e limites por IP e por chave.
- **Avisos e tempo real (H):** consumidores do outbox no worker, `NOTIFY`/`LISTEN`, WebSocket `/api/crm/v1/tempo-real` (token na primeira mensagem), REST de avisos e a consulta M8 do outbox em `FALHOU`.
- **CRM (I, J, K):** rotas e menu por perfil, telas de configuração, de operação (fila, reserva, ficha, tarefas, sino de avisos) e o painel de funil e equipe (visões SQL `painel.funil` e `painel.equipe`, KPIs com definição e fonte).
- **Fechamento (L):** `AGENTS.md`, `docs/02`, `03`, `09`, `11` e `pendencias.md` atualizados; blocos antigos "NÃO validado" reconciliados com as validações feitas depois (cada um mantém o texto original riscado e a atualização datada).

### Validado

- **Comandos no host, contra o `db` do Compose (04/12/2026):** `pnpm turbo run lint typecheck test build --force`: **20 de 20 tarefas, 0 em cache**. Testes: api 402 (45 arquivos), crm 44 (9), ui 24 (6), contracts 11 (4), kernel 7 (1). `pnpm audit --audit-level high`: sem alta; 1 moderada (`@stablelib/ed25519` via `@clerk/express`, sem correção publicada). Containers `db`, `api`, `worker` e `crm` saudáveis.
- **BrowserOS neo (coordenador, CEO logado, 04/12/2026, contra os containers):**
  - Roteiro passos 1 a 3 (Tarefa I): fila de teste EXEMPLO FICTÍCIO e chave criadas; ativação bloqueada com mensagem legível e sem o código na tela; depois de definir horário, prazo (EXEMPLO FICTÍCIO), carteira e horário de trabalho do CEO, fila e chave ficaram ativas.
  - Passos 4 a 7 (Tarefa J): `curl` na porta pública → 201 com protocolo; lead atribuído ao CEO, com prazo, na fila de teste; ficha legível; etapa Novo → Em contato; Perdido pede motivo; concluir sem próxima ação dá erro e com próxima cria a tarefa seguinte; o aviso abre a ficha e é marcado como lido; nenhuma URL com dado pessoal.
  - Painel (Tarefa K): `/painel` abre pelo menu; três jornadas rotuladas, sem total; "Metas: [PENDENTE]"; 3 min úteis até o primeiro contato do lead do roteiro; cores só #F25017, #FB8627, #595959 e neutros, sem gradiente; dica da "Conversão" alcançada pelo Tab, com anel laranja, definição e fonte, fecha com Esc.
  - Em todas as telas: 1280 e 1440 sem rolagem horizontal, anel de foco #F25017, console sem erros nem avisos. Alerta de erro de ação por linha visível e com foco depois da correção de UX.
- Detalhes dos testes de cada tarefa (nomes do plano mestre T1.1 a T1.9, RED por mutação, integração com PostgreSQL) estão nas entradas das Tarefas A a K.

### NÃO validado

- **Entrega do aviso em tempo real no navegador** (critério 4.5 do plan-003): o BrowserOS neo não abre WebSocket para `127.0.0.1` (REST funciona; a API, o Vite e um `nc` na 8765 receberam 0 bytes). Do lado do servidor, o upgrade a partir do host responde 101 e o aviso é gravado; no navegador o sino cai no modo "Avisos em tempo real desligados" e lista o aviso ao recarregar. É limite do ambiente, não defeito conhecido do código, mas **a ponta de tela não foi vista**.
- **Hover e toque reais da dica dos KPIs:** o overlay do agente intercepta o ponteiro; só teste de componente (jsdom) e eventos de DOM.
- **Seletor de conta do gestor de parceiro (D7) e 403 do atendente no painel:** só testes (sem logins desses perfis).
- **Token real do Clerk no WebSocket** (renovação a cada ~60 s) e o comportamento atrás do Cloudflare Tunnel.
- **Revisão final do branch** (Opus, com o `revisor-seguranca`) e a rodada de correções dos itens adiados: fora desta tarefa.
- **Itens adiados e decisões do usuário:** `docs/pendencias.md` §10 e §11 (inclui feriados, funil padrão EXEMPLO FICTÍCIO em produção, recriar o `crm_dev`, M5 ainda aberto e o chunk do Vite acima de 800 kB, hoje 1.131 kB, gzip 326 kB).
- Nomes `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE` e `CRM_PUBLICO_JANELA_MS` ainda faltam no `.env.example` (ação do usuário).

### Desvios do plano (registrados)

- **M5 não foi resolvido** (o plano o listava como dívida que a fase resolveria; nenhuma tarefa o atribuiu). Registrado como aberto em `pendencias.md` §9. O M8 foi resolvido na Tarefa H.
- **Feriados** não entram no horário útil (decisão do plano); os KPIs dizem que feriado conta como dia útil.
- **Tarefa I:** CORS do `/api/crm` passou a aceitar `PUT` e `DELETE`; React Hook Form não entrou (formulários com estado controlado e os esquemas Zod dos contratos); `window.confirm` nas exclusões; endpoint R5 `PATCH /usuarios/:id/contas` acrescentado.
- **Tarefa J:** rotas novas `GET /atendimento/leads/:id/funil` e `GET /atendimento/rotulos-da-fila`; as telas de disponibilidade e de horário de trabalho do atendente vieram para cá (o rodízio não achava ninguém sem elas).
- **Tarefa K:** `DefinicaoKpi` ficou local no CRM, e o seletor de conta do painel usa a rota de rótulos da fila.
- **Tarefa F:** `CRM_TRUST_PROXY` mudou de padrão (lista de proxies confiáveis `loopback,uniquelocal`; saltos recusados em produção), o que também vale para o `/api/crm`.
- **Tarefa H:** na redistribuição manual de tarefa já alertada, `Distribuicao.redistribuir` emite direto um `PrazoEstourado` só para o novo responsável.
- **Tarefa G:** FK composta `contato_lead_mesma_jornada` passou a ser modelada no `schema.prisma`; o checksum de uma migration foi ajustado à mão no `crm_dev`.
- **Painel:** a leitura entre schemas é permitida só em visões do schema `painel` (R6).

### Dependências novas da Fase 1 (justificativa curta; a completa está na entrada de cada tarefa)

- `pg-boss` 12.38.2 (api): fila de tarefas sobre o PostgreSQL para o verificador de prazos periódico, atrás da porta `FilaDeTarefas` (ADR §1). `@opentelemetry/api` 1.10.0 entrou como par automático dele (só a API de rastreamento, sem SDK).
- `date-fns` 4.4.0 e `@date-fns/tz` 1.5.0 (api): horário útil no fuso `America/Sao_Paulo`, confinados ao adaptador `FusoSaoPaulo`.
- `ws` 8.23.0 e `@types/ws` 8.18.2 (api): servidor WebSocket acoplado ao servidor HTTP; o Node 24 não tem servidor WebSocket nativo, e o `ws` não tem dependências transitivas.
- `react-router` 8.5.2 (crm): a casca da Fase 0 não tinha roteador; uso só o modo declarativo.
- `@tanstack/react-table` 9.3.1 (crm): tabela da fila de leads com colunas declaradas; só o núcleo, filtros e paginação no servidor.
- `recharts` 3.11.0 (crm): gráfico de barras do painel, carregado só na rota `/painel` (452 kB, gzip 130 kB); o painel ganha gráficos a cada fase.

Todas com versão exata e lockfile congelado; as versões estão em `docs/02-stack.md`.

## 2026-12-04 — Fase 1, Tarefa K: rodada de correção 2 (toque na dica do painel)

Branch `fase-1-captura-fila`. Corrige os achados da re-revisão (`.superpowers/sdd/plan-003-fase-1-captura-fila/task-K-rereview-1.md`).

### Corrigido

- **Toque na dica** (`apps/crm/src/paginas/painel/definicao-kpi.tsx`):
  - no toque real, o navegador emite `mouseover` e `focus` de compatibilidade antes do `click`. A rodada 1 lia o estado já aberto por esses eventos, então o primeiro toque abria e fechava a dica;
  - agora o estado é guardado no `pointerdown` e a alternância parte dele: o primeiro toque abre e o segundo fecha.
- **Blur:**
  - o botão não fecha a dica quando o foco vai para dentro do invólucro;
  - nem quando o ponteiro está sobre a dica (ex.: clicar no texto para selecioná-lo).
- **Teclado:**
  - o primeiro Enter ou Espaço depois do foco que abriu a dica a mantém aberta;
  - os acionamentos seguintes alternam;
  - Esc continua fechando.
- Comentário "somam certo" em `painel/dominio/numeros.ts` alinhado ao texto novo.

### Testes

- **Novos ou alterados** em `apps/crm/test/painel.test.tsx`:
  - `toque_alterna_a_dica`, que agora simula a sequência real `pointerdown(touch) → mouseover → focus → click` e o segundo toque;
  - `blur_para_a_propria_dica_nao_fecha`;
  - `enter_depois_do_foco_nao_fecha_a_dica`.
- **Resultados:**
  - `pnpm turbo run lint typecheck test --filter=@mosaico-crm/crm`: verde, com crm 44 testes;
  - lint e typecheck da api: verdes.
- **Não validado:**
  - o toque foi coberto **só por teste de componente (jsdom)**, sem validação em navegador real;
  - a emulação de toque no BrowserOS neo não foi feita: a camada do agente intercepta o ponteiro (`elementFromPoint` devolve o overlay do agente). **Continua NÃO validado** e está em `docs/pendencias.md` §11.

## 2026-12-04 — Fase 1, Tarefa K: rodada de correção 1 do painel

Branch `fase-1-captura-fila`. Corrige os achados da revisão da Tarefa K (`.superpowers/sdd/plan-003-fase-1-captura-fila/task-K-review.md`). Nenhuma dependência nova.

### Validação no BrowserOS neo feita pelo coordenador (04/12/2026, com o CEO logado, antes desta rodada)

- `/painel` abre pelo menu.
- As três jornadas aparecem rotuladas, sem total.
- "Metas" mostra [PENDENTE].
- O lead do roteiro mostra 3 min úteis.
- Só aparecem as cores #F25017, #FB8627 e #595959, mais neutros, sem gradiente.
- O console fica limpo.
- Em 1280 e 1440 não há rolagem horizontal.
- A dica da "Conversão" é alcançada pelo Tab, com anel laranja, definição e fonte, e fecha com Esc.

**Não validado:**
- o seletor do gestor de parceiro e o 403 do atendente (não há logins desses perfis);
- ~~a revalidação desta rodada no navegador está pendente~~ **Feita pelo coordenador em 04/12/2026, depois desta rodada:** "n = 1" aparece junto da mediana, as barras têm a cor #F25017 com contorno grafite #1F1F1F, o console fica limpo e Esc fecha a dica. Hover e clique reais do ponteiro **não** puderam ser exercitados (overlay do agente); a lógica foi conferida com eventos de DOM (`mouseenter` abre, `mouseleave` fecha, `click` abre) e o ponteiro indo para dentro da dica (WCAG 1.4.13) só tem teste de componente.

### Corrigido

- **Dica dos KPIs (WCAG 1.4.13):**
  - o mouse fica no invólucro do botão e da dica, encostados e sem vão, então o ponteiro passa do botão para a dica sem fechá-la;
  - Esc fecha de qualquer lugar da página enquanto a dica está aberta;
  - o clique alterna a dica no toque; com mouse, o clique não fecha. A primeira versão fechava no mesmo toque e foi corrigida na rodada 2 (abaixo). Coberto só por teste de componente (jsdom), **não validado em navegador real**;
  - o texto passou para `text-sm`.
- **Textos dos KPIs** (`KPIS_PAINEL` e `docs/13-painel-e-kpis.md`):
  - a conversão avisa que leads recentes ainda podem mudar de etapa, então a comparação favorece o período mais antigo;
  - "somam certo" virou "são contados da mesma forma";
  - "fila de origem" virou "fila atual do lead", que é o que a visão usa;
  - "Feriados contam como dia útil, pois não há calendário aprovado".
- **Migration nova `20261204180000_painel_grade_vazia_e_equipe`** (a aplicada não foi editada):
  - `painel.minutos_uteis` devolve NULL para grade vazia, nunca 0. A tabela `fila` já recusa `[]` por CHECK, então isso é defesa do painel;
  - `painel.equipe` foi recriada sem a coluna `tem_horario`, que não era usada.
  - Aplicada no `crm_dev` com `docker compose restart api`.
- **Consulta da equipe:**
  - uma consulta só, sobre uma base `MATERIALIZED` limitada a quem entrou desde o início do período anterior ou ainda está aberto;
  - o tempo útil é calculado uma vez por lead;
  - `GROUPING SETS` devolve as linhas por jornada e por atendente;
  - o atendente ganhou `medidos` (o n da mediana) no contrato.
- **Capacidade `painel.ver`:** o domínio confere a capacidade da matriz do `acesso` (`atorPainelDe`), além do perfil.
- **Tela:**
  - a mediana mostra o n ("2 h 00 min úteis (n = 3)") nas duas tabelas;
  - `scope="col"` explícito;
  - o nome acessível do gráfico é "Entradas, ganhos e perdidos por jornada no período.";
  - as barras têm contorno grafite, para dar 3:1 ao #FB8627;
  - as cores saem dos tokens CSS, com o hex como reserva nos testes.
- **Opcionais da revisão:**
  - teste que nenhum arquivo do módulo `painel` cita SQL de outro schema;
  - nota no doc sobre `DROP VIEW` e recriar a visão ao mudar coluna usada por ela.
- **Teste instável:** `casca.test.tsx` (`com_perfil_mostra_nome_e_perfil`) falhou uma vez sob a carga do turbo e passou sozinho três vezes. Agora espera o link "Início" ficar ativo.

### Testes

- Novos ou alterados:
  - `test/painel/escopo.test.ts`: `painel_segue_a_capacidade_painel_ver_da_matriz`, `sem_a_capacidade_nem_o_ceo_ve` e `codigo_do_painel_nao_cita_tabelas_de_outros_schemas`;
  - integração: `grade_vazia_devolve_null_e_nunca_zero`, `equipe_le_so_leads_do_periodo_ou_abertos` e o `medidos` por atendente;
  - CRM: `dica_alcancavel_pelo_ponteiro_e_fecha_com_esc_de_qualquer_lugar`, `toque_alterna_a_dica`, o n na mediana e o `scope`.
- `pnpm turbo run lint typecheck test build`: 20/20 tarefas. api 402, crm 42, contracts 11, ui 24, kernel 7.

## 2026-12-04 — Fase 1, Tarefa K: painel inicial de funil e equipe (T1.9)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa K. Definições e fontes em `docs/13-painel-e-kpis.md`.

### Dependência nova (justificativa)

- `recharts` 3.11.0 (`apps/crm`, versão exata, a prevista no plan-003). Serve para o gráfico de barras do funil por jornada, com as cores dos tokens (`#F25017`, `#FB8627` e o neutro `#595959`), sem gradiente e sem animação com `prefers-reduced-motion`. Desenhar o SVG à mão não compensa: o painel ganha gráficos a cada fase. O pacote só carrega na rota `/painel` (`React.lazy`), num pedaço de 451 kB (129 kB gzip). O Context7 estava indisponível (sem autorização), então a API foi conferida pelos tipos instalados (`responsive`, `isAnimationActive`, `accessibilityLayer`). Depois de atualizar o branch, rode `docker compose restart crm`.

### Implementado

- **Migration `20261204120000_painel_visoes`:** schema `painel` com:
  - a função `painel.minutos_uteis(inicio, fim, grade)`, que calcula o horário útil no fuso America/Sao_Paulo com a convenção do `horario.ts`;
  - as visões `painel.funil` (lead, jornada, conta, campanha, nicho, categoria base da etapa e entrada);
  - e `painel.equipe` (responsável, primeiro contato, que é a primeira tarefa concluída, os minutos úteis até ele na grade da fila de origem, e a tarefa aberta).

  Pela R6, são a única leitura entre schemas permitida. O schema não entra no `schema.prisma`.
- **Módulo `apps/api/src/modules/painel`** (domínio, casos de uso, adaptador, entrada, dublês):
  - escopo decidido no servidor: o CEO vê tudo; o gestor de afiliados, só AFILIADO; o gestor de parceiro, a conta escolhida da carteira (obrigatória com mais de uma; padrão com uma; fora da carteira, `NAO_ENCONTRADO`; carteira vazia, `SEM_PERMISSAO`); o atendente recebe 403;
  - período com no máximo 366 dias, e o anterior do mesmo tamanho;
  - SQL só com parâmetros; as colunas de agrupamento saem de um mapa fixo.
- **API:**
  - `GET /api/crm/v1/painel/funil` (agrupamento por jornada, conta, campanha ou nicho) e `GET /api/crm/v1/painel/equipe`;
  - `no-store`, só agregados, toda linha rotulada pela jornada, sem total entre jornadas;
  - contratos e `KPIS_PAINEL` (definição e fonte de cada KPI) em `packages/contracts/src/painel.ts`.
- **Teste de arquitetura:** regra `painel-nao-importa-casos-de-uso-de-outros-modulos` (dependency-cruiser). O painel não importa outro módulo, exceto o `index.ts` do `acesso`, para o tipo do usuário. A regra tem fixture própria.
- **CRM `/painel`** (menu "Painel", capacidade `painel.ver`):
  - filtros rotulados (início e fim do período, jornada, conta, campanha, nicho e agrupamento), guardados na URL só com datas e ids;
  - seletor D7 de conta sem "Todas" para o gestor de parceiro;
  - gráfico Recharts com alternativa em texto (nome acessível com os números) e tabelas: funil com o período anterior, equipe e prazos por jornada, desempenho por atendente e por jornada;
  - cada cabeçalho de KPI é um botão de 44 px com a dica de definição e fonte, que abre no mouse e no foco, fecha com Esc e tem posição fixa para não ser cortada pela tabela;
  - a frase "Metas: [PENDENTE]".

### Validado

- **Testes da API com PostgreSQL** (`apps/api/test/painel/painel.integracao.test.ts`, dados fixos EXEMPLO FICTÍCIO): `conversao_usa_categoria_base`, `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`, `tempo_primeiro_contato_em_horario_util`, `tarefas_atrasadas_contam_tarefas_distintas_nunca_eventos`, `painel_gestor_parceiro_filtrado_pela_carteira` e `gestor_de_afiliados_ve_so_a_jornada_afiliado`.
  - Sexta às 17h até segunda às 9h dá 120 min úteis, o mesmo resultado do `somarPrazoUtilNaGrade` do atendimento.
  - Dois `PrazoEstourado` da mesma tarefa contam uma só tarefa.
  - Todos os seis falharam primeiro (módulo inexistente).
- **Rotas** (`rotas-painel.test.ts`): 401, 403 para o atendente, `no-store`, o escopo do gestor de afiliados e do gestor de parceiro chegando ao leitor, e 400 para consulta inválida (datas invertidas, mais de 366 dias, campo extra, agrupamento desconhecido).
- **Arquitetura:** `painel_nao_importa_casos_de_uso_de_outros_modulos`.
- **Contratos:** `kpi_tem_definicao`, que liga cada campo numérico das respostas a um KPI com definição e fonte.
- **Componentes** (`apps/crm/test/painel.test.tsx`), todos vistos falhando antes da tela existir:
  - `kpi_tem_definicao` (foco, Esc e mouse em cada KPI);
  - `jornadas_nunca_somadas_num_mesmo_total_sem_rotulo`;
  - `mostra_tempo_util_e_desempenho_por_atendente`;
  - `filtros_do_periodo_vao_para_a_api_rotulados`;
  - `painel_gestor_parceiro_com_varias_contas_usa_o_seletor_da_carteira`;
  - `atendente_nao_ve_o_painel`.
- **Suíte completa:** `pnpm turbo run lint typecheck test build`, 20/20 (api 397 testes; crm 40; contracts 11).
  - Numa das execuções, um teste do `crm` falhou por tempo sob carga e passou nas seguintes. As esperas iniciais do teste do painel (pedaço carregado sob demanda) passaram a 5 s.
- **Tamanho do pedaço principal do CRM:**
  - antes: 1.124,42 kB (gzip 324,24);
  - depois: 1.130,77 kB (gzip 326,01).

  A diferença vem do item de menu, das definições de KPI no pacote de contratos e de um pedaço compartilhado novo. O aviso de mais de 800 kB já existia.
- **Docker:** `api` e `crm` reiniciados e saudáveis. A migration foi aplicada no `crm_dev`, e `painel.funil` devolve o lead fictício do roteiro, com 2,9 min úteis até o primeiro contato. `GET /api/crm/v1/painel/funil` sem token responde 401. `GET 127.0.0.1:5280/painel` responde 200, e o Vite do container serve o `recharts`.

### Não validado

- ~~A tela no BrowserOS neo~~ **Validada pelo coordenador em 04/12/2026** (ver "Validação no BrowserOS neo feita pelo coordenador" na rodada 1 desta tarefa).
- ~~Revisões pendentes~~ **Feitas:** o `guardiao-da-marca` pediu ajustes (corrigidos nas rodadas 1 e 2) e a revisão de código (Opus) aprovou, sem críticos nem importantes. A revisão do `revisor-seguranca` desta tarefa não foi registrada: segue para a revisão final do branch.
- **Desempenho das visões com volume:** o tempo útil é calculado por lead a cada leitura. Na Fase 1 o volume é pequeno; com volume grande, vale uma projeção materializada.
- **Pendências com a gestão:** feriados (fora do horário útil), limite de "dias parado" e metas (**[PENDENTE]**).
- **Definições a confirmar (RECOMENDADO):** "primeiro contato = primeira tarefa concluída" e "parado = sem próxima ação em dia".

## 2026-12-04 — Fase 1, Tarefa J: telas de operação (parte da T1.7)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa J.

### Dependência nova (justificativa)

- `@tanstack/react-table` 9.3.1 (`apps/crm`, versão exata, publicada em 12/10/2026): a fila de leads precisa de uma tabela com colunas declaradas e células com componentes, sem escrever a lógica de tabela à mão. É a versão prevista no plan-003; uso só o núcleo (`tableFeatures({})`, `createColumnHelper`, `useTable`, `table.FlexRender`). Filtros e paginação ficam no servidor (a tabela recebe só a página pedida). API conferida pelo Context7 (exemplos oficiais da v9). Depois de atualizar o branch, `docker compose restart crm` instala o pacote no volume do container.

### Implementado

- **Fila de leads** (`/leads`, quem tem `leads.ver`): tabela TanStack com lead (link para a ficha), jornada, conta, etapa, responsável, próxima ação com vencimento e selo "Prazo estourado", sinais (morno, na reserva, ganho/perdido) e recebido em. Filtros do plano mestre: jornada, conta, campanha, nicho, etapa, responsável, prazo estourado e morno, combinados com E, guardados na URL (só ids e valores fixos, nunca nome ou contato). Paginação no servidor (20 por página).
- **Fila reserva** (`/reserva`, só o CEO pelo menu): a mesma tela com `naReserva=true` fixo.
- **Ficha do lead** (`/leads/:id`): dados da jornada e contato, atribuição (origem, UTMs, clique de anúncio), funil com etapa atual e **mover etapa** (motivo obrigatório para PERDIDO; próxima ação obrigatória ao reabrir), tarefa aberta com **concluir** (cria a próxima ação ou encerra numa etapa GANHO/PERDIDO; a tela exige a próxima antes de enviar), nova nota e linha do tempo. Aviso **"possível mesmo contato"** só com link para o outro registro visível (nunca funde) e a frase "Há registro relacionado fora do seu acesso" quando houver.
- **Minhas tarefas** (`/tarefas`): as de hoje e as atrasadas, com link para o lead; bloco **Meu atendimento** com a disponibilidade (Ficar disponível / indisponível, `PUT /atendimento/eu/disponibilidade`) e o horário de trabalho.
- **Horário de trabalho do atendente** (`/configuracao/atendentes/:usuarioId`, só o CEO): grade semanal (`PUT /atendimento/atendentes/:id/horario`), aberta pelo link "Horário de trabalho" de cada membro na carteira da fila. A Tarefa I deixou estas duas telas para cá; sem elas, o rodízio não tinha como achar um atendente disponível.
- **Sino de avisos** no topo: contador de não lidos (`GET /notificacoes/avisos`), painel com os avisos (abre o lead e marca como lido), Esc fecha e devolve o foco, região `aria-live` anuncia "Novo aviso". Estado do canal ("Tentando de novo…") no painel.
- **Canal de tempo real no cliente** (`src/tempo-real/canal.ts`): token do Clerk só na mensagem `autenticar` (URL sem query, sem subprotocolo); reautenticação antes de o token expirar (lê o `exp`, renova 15 s antes; pede token sem cache ao Clerk se o do cache estiver perto do fim); reconexão com espera crescente (1 s dobrando até 30 s, variação de 50 a 100%); 4403 para, 4401 só volta com token novo; ping do app a cada 50 s (nunca durante a reautenticação) e, sem pong em 15 s, fecha e reconecta. Cada sinal (`aviso`, `ressincronizar` e cada conexão nova) só invalida as consultas de avisos, leads e tarefas: os dados vêm sempre pela API REST.
- **CSP do build:** `connect-src` inclui a origem `ws(s)://` da API.
- **API:** `GET /api/crm/v1/atendimento/leads/:id/funil` (funil do lead com as etapas, mesma visibilidade da ficha, `no-store`, sem auditoria por não ter dado pessoal). Sem ela, quem não é CEO não conseguia listar as etapas para mover. Contrato `respostaMoverEtapa` acrescentado em `packages/contracts`.
- **Menu:** grupo "Operação" com Fila de leads (`leads.ver`), Minhas tarefas (`leads.trabalhar`) e Fila reserva (`filas.configurar`). As telas de operação carregam sob demanda (`React.lazy`).

### Validado

- Testes de componente do plano: `fila_filtra_por_prazo_estourado`, `concluir_tarefa_exige_proxima_na_tela` e `aviso_novo_aparece_sem_recarregar` (WebSocket simulado). Cada um foi visto falhar por mutação (filtro ignorado, validação da próxima removida, sinal de aviso sem recarregar), com a mutação desfeita.
- Cliente do canal, 8 testes (`test/tempo-real.test.ts`), entre eles `token_nunca_vai_na_url_so_na_primeira_mensagem`, `reautentica_antes_de_o_token_expirar`, `reconecta_com_espera_crescente_e_teto`, `para_em_4403_e_so_tenta_de_novo_em_4401_com_token_novo`, `sem_pong_fecha_e_reconecta` e `ping_e_esparso_e_nunca_durante_a_reautenticacao`. Mutação: token na URL, sem renovação e espera fixa, cada uma derruba o teste correspondente.
- API: `funil_do_lead_para_quem_ve_o_lead` (RED: 404 antes da rota) e a rota nova nos testes de 401 e de lead alheio (404).
- `pnpm turbo run lint typecheck test build` 20/20 (api 385 testes em 42 arquivos; crm 31 testes em 8 arquivos).
- Docker: `crm` e `api` reiniciados e saudáveis; o Vite do container resolve `@tanstack/react-table`; `GET 127.0.0.1:5280/leads` → 200; upgrade do WebSocket com `Origin: http://127.0.0.1:5280` → 101; `GET .../leads/:id/funil` sem token → 401; `POST /api/publico/v1/leads` com o corpo do roteiro e chave inexistente → 400 `CHAVE_INVALIDA` (o corpo passa na validação).

### Correção (rodada 1 da revisão, 04/12/2026)

- **API:** `GET /api/crm/v1/atendimento/rotulos-da-fila` (`ConsultaLeads.rotulosDaFila`) devolve o escopo de quem chama (`TUDO`, `JORNADA`, `CONTAS`, `FILAS`), a jornada fixa do gestor de afiliados e os nomes de conta, campanha, nicho e etapa **só dentro da visibilidade** (regras da Tarefa G): atendente, as contas das filas da carteira dele e o que há nos leads visíveis; gestor de parceiro, as `contasNaCarteira`; gestor de afiliados, só o que há nos leads AFILIADO; CEO, tudo. Os nomes do catálogo vêm pela porta `NomesDoCatalogo` (adaptador `NomesPorCatalogo` sobre o `index.ts` do módulo `catalogo`, ligado em `composicao.ts`; nenhuma tabela de outro módulo). `no-store`, sem dado pessoal. Contrato `respostaRotulosDaFila`.
- **Fila:** filtros de conta, campanha, nicho e etapa para todos os perfis que trabalham a fila, a partir dessa rota; nomes de conta e etapa na tabela para quem tem a visibilidade. **Seletor D7:** com mais de uma conta visível (gestor de parceiro com várias contas na carteira), aparece o seletor "Conta" só com essas contas; com uma só, não aparece. O gestor de afiliados não vê o filtro de jornada (só tem AFILIADO). Pessoa continua "Você"/"Outra pessoa" fora do CEO.
- Texto da fila reserva: "Abra cada lead para trabalhar." (a tela não tem atribuir nem redistribuir).
- Ficha: serviço com o nome oficial ("Não sei" para `nao-sei`) e códigos do afiliado com os textos de opção do site. Sino: fecha com clique fora e quando o foco sai dele.
- Testes: `rotulos_da_fila_so_dentro_da_visibilidade` (atendente, atendente alheio, gestor de parceiro, gestor de afiliados, CEO, 403 sem conta, 400 com consulta, `no-store`; a mutação "devolver tudo" derruba o teste) e a rota no teste de 401; componentes `fila_mostra_filtros_e_seletor_de_conta_d7_dentro_da_visibilidade` e `fila_do_atendente_com_uma_conta_sem_seletor_e_com_etapa`; asserções novas de clique fora e de foco no sino e do nome do serviço na ficha. `pnpm turbo run lint typecheck test build` 20/20 (api 386; crm 33). Docker: `GET .../rotulos-da-fila` sem token → 401.
- Não feito: o link "possível mesmo contato" continua sem a jornada do outro registro (a API devolve só os ids). A consulta no Prisma (`idsDosLeadsVisiveis`, `distinct` com o filtro de visibilidade) não tem teste de integração com banco.

### Validação no BrowserOS neo (04/12/2026, controlador, CEO logado)

- **Passos 4 a 7 do roteiro: ok.**
  - `curl` na porta pública → 201 com protocolo; o lead foi atribuído ao CEO, com prazo.
  - A ficha mostra os rótulos legíveis.
  - A etapa mudou de Novo para Em contato, e Perdido pede o motivo.
  - Concluir sem a próxima ação dá erro; com ela, a tarefa é concluída e a nova é criada, e a nova aparece em `/tarefas`.
  - O clique no aviso abre a ficha e marca o aviso como lido.
  - Nenhuma URL tem dado pessoal; sem rolagem horizontal em 1280 e 1440; console limpo.
- **NÃO validado: entrega em tempo real no navegador.** O BrowserOS neo não abre nenhum WebSocket para 127.0.0.1: a API, o Vite e um ouvinte `nc` simples na porta 8765 receberam 0 bytes, enquanto o REST funciona.
  - Do lado do servidor: o upgrade a partir do host responde 101, e o aviso `LEAD_ATRIBUIDO` foi gravado.
  - O sino mostra "Avisos em tempo real desligados" e lista o aviso depois de recarregar.
  - É limite do ambiente de validação, não defeito do código; ainda precisa ser validado em outro navegador.

### NÃO validado

- ~~BrowserOS neo (passos 4 a 7, 1280 e 1440, foco e console)~~ **Validado pelo coordenador em 04/12/2026** (ver "Validação no BrowserOS neo" acima). **Continua NÃO validado:** o aviso chegando sem recarregar, por limite do ambiente (nenhum WebSocket do BrowserOS neo chega a `127.0.0.1`).
- ~~Revisão do `guardiao-da-marca`~~ **Feita** (pronto com ressalvas; corrigidas na rodada 1 da revisão).
- Token real do Clerk no canal (renovação a cada ~60 s contra a API de verdade): só com o WebSocket simulado e com o relógio falso.
- O aviso do bundle (`index` com mais de 800 kB) já existia na Tarefa I (1.095 kB); as telas novas ficaram em pedaços próprios.

## 2026-12-04 — Fase 1, Tarefa I: telas de configuração (parte da T1.7)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa I.

### Dependência nova (justificativa)

- `react-router` 8.5.2 (`apps/crm`, versão exata, publicada em 18/11/2026): a casca da Fase 0 não tinha roteador e as telas de configuração precisam de endereço próprio (voltar, recarregar, link direto para uma fila ou um funil). É a versão prevista no plan-003; uso só no modo declarativo (`BrowserRouter`, `Routes`, `NavLink`, `useParams`), sem carregadores nem SSR. Depois de atualizar o branch, `docker compose restart crm` instala o pacote no volume do container.

### Implementado

- **Rotas e menu por perfil:** `BrowserRouter` no `App`; a `Casca` carrega o `/eu` e repassa o perfil às páginas pelo `Outlet`. O menu (`app/navegacao.ts`) mostra cada item conforme as **capacidades devolvidas pela API** (nunca do Clerk nem do estado do cliente): o grupo "Configuração" só aparece com `catalogo.configurar`, `filas.configurar`, `funis.configurar` ou `usuarios.gerenciar` (hoje, só o CEO). Entrar pela URL sem a capacidade mostra "Sem permissão para esta área." e não chama a API (a API recusa de qualquer forma).
- **Catálogo** (`/configuracao/contas|ofertas|campanhas|nichos|landings|chaves`): criar, listar paginado no servidor, editar (painel lateral) e excluir (confirmação do navegador). **Chaves:** valor, estado, fila, botões Ativar/Desativar; o erro `FILA_SEM_RESPONSAVEL` aparece como texto legível com o rótulo da chave, sem o código cru.
- **Filas** (`/configuracao/filas` e `/configuracao/filas/:id`): criar (nome, jornada, contas); na tela da fila, situação com Ativar/Desativar e o **bloqueio** "Falta definir: horário de atendimento e/ou prazo de primeiro contato" (botão desabilitado e descrito pelo aviso), dados e contas, carteira (adicionar e remover membros ativos), grade de horário semanal (sem valor de fábrica, D4), prazo em minutos e redistribuição automática.
- **Funis** (`/configuracao/funis` e `/configuracao/funis/:id`): criar funil da conta ou da campanha, renomear, excluir (menos o padrão); etapas com categoria base, ordem, selo "Exemplo fictício" com Aprovar, editar e excluir com etapa de destino e motivo.
- **Usuários** (`/configuracao/usuarios`): lista, convite (com contas quando o perfil é gestor de parceiro) e a **carteira de contas do gestor de parceiro** (D7) num painel lateral.
- **API (R5):** `PATCH /api/crm/v1/usuarios/:id/contas` no módulo `acesso` (domínio `definirCarteira` → caso de uso `AlterarContasDoGestor` → rota; porta `VerificadorDeContas` ligada ao repositório do `catalogo` na `composicao.ts`). Só CEO, só alvo `GESTOR_PARCEIRO` não inativo, cada conta precisa existir, auditoria `usuario.contas_alteradas` só com ids. Contrato `corpoAlterarContas` em `packages/contracts`.
- **CORS do `/api/crm`:** `Access-Control-Allow-Methods` passou a incluir `PUT` e `DELETE`. As rotas de horário, prazo, redistribuição, remoção de membro e exclusões já usavam esses métodos, mas o navegador (CRM em `:5280`, API em `:3333`) recusaria o preflight.
- **Formulários** validam com os esquemas do `packages/contracts` (`analisar`) antes de enviar; o erro de campo da API (`detalhes.campo`) volta ao campo certo (`ErroApi.campo`). O cliente ganhou `requisitar(metodo, caminho, consulta, corpo)` e as respostas são validadas pelos contratos de resposta.
- **`packages/ui`:** `CampoTexto` e `CampoSelecao` (rótulo visível, ajuda, erro com `aria-invalid`, `aria-describedby` e `role="alert"`).

### Validado

- Testes de componente do plano: `ativar_chave_mostra_erro_sem_responsavel`, `fila_sem_prazo_mostra_bloqueio`, `menu_mostra_configuracao_so_para_ceo`; RED provado por mutação (mapeamento do erro removido, bloqueio desligado, menu sem filtro, guarda de rota desligada), cada mutação desfeita.
- Mais: `requisitar_monta_o_caminho_traduz_o_campo_e_aceita_204` (CRM), `campo_texto_tem_rotulo_e_anuncia_o_erro` e `campo_selecao_lista_opcoes_e_ajuda` (UI), 4 testes do caso de uso `AlterarContasDoGestor` (RED: classe inexistente) e 3 de HTTP (`ceo_vincula_contas_ao_gestor_de_parceiro`, `vincular_contas_so_ceo_e_so_gestor_de_parceiro`, `cors_crm_permite_put_e_delete`, todos vistos falhando antes da implementação).
- `pnpm turbo run lint typecheck test build` 20/20 (api 384 testes em 42 arquivos, arquitetura verde; crm 20 testes).
- Docker: `crm` e `api` reiniciados e saudáveis; o Vite do container resolve `react-router`; `GET 127.0.0.1:5280/configuracao/chaves` → 200 (fallback do SPA); preflight `PUT` de `http://127.0.0.1:5280` → 204 com `PUT, DELETE`; `PATCH /usuarios/:id/contas` sem token → 401.

### Validação no BrowserOS neo (04/12/2026, controlador, CEO logado)

- **Passos 1 a 3 do roteiro: ok.** Fila de teste "Teste roteiro afiliados (EXEMPLO FICTÍCIO)" e chave "Teste roteiro". A ativação foi bloqueada com a mensagem legível, sem o código na tela. Depois de definir o horário (EXEMPLO FICTÍCIO), o prazo de 30 min (EXEMPLO FICTÍCIO), a carteira e o horário de trabalho do CEO, a fila e a chave ficaram ativas.
- **Outros checks:** sem rolagem horizontal em 1280 e 1440; anel de foco `#F25017`; console sem erros nem avisos em 13 telas.
- **Achado:** em `/configuracao/chaves`, o alerta de erro de "Ativar" numa linha de baixo aparecia acima da tabela, fora da área visível (o foco ficava no botão). Corrigido na rodada de UX: o alerta de ação por linha recebe o foco e é rolado até a vista (`AlertaErro focar`, rolagem sem animação com `prefers-reduced-motion`), nas chaves, na exclusão do catálogo, na aprovação de etapa e na remoção de membro da carteira. Teste `erro_de_acao_na_linha_recebe_foco_e_rola_ate_a_vista`.
- ~~Validação no BrowserOS da correção do achado: pendente.~~ **Feita pelo coordenador em 04/12/2026:** em 1280 e 1440 o alerta fica visível (topo 417 e base 483 de 900) e com foco.

### NÃO validado

- ~~BrowserOS neo (passos 1 a 3, 1280 e 1440, foco e console)~~ **Validado pelo coordenador em 04/12/2026** (seção acima).
- ~~Revisão do `guardiao-da-marca`~~ **Feita:** aprovado, com 3 itens de severidade baixa (botão `sm` de 32 px, "Landings" em inglês, tom "info" azul) em `docs/pendencias.md`.
- Seletores e nomes usam só a primeira página das listas (até 50 itens): com mais de 50 contas, ofertas, filas ou usuários, os demais não aparecem nos seletores. A tela da fila procura a fila nas páginas da lista (não há `GET /filas/:id`).
- Exclusões usam `window.confirm`, não o diálogo de confirmação do design system.
- O convite de usuário pela tela dispara o convite real do Clerk (outbox); não foi exercitado no container.

## 2026-12-03 — Fase 1, Tarefa H: avisos internos e tempo real (T1.8)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa H. Contrato em `docs/09-contratos-api-e-seguranca.md` ("Avisos internos e tempo real").

### Dependências novas (justificativa)

- `ws` 8.23.0 (API): servidor WebSocket acoplado ao mesmo servidor HTTP do Express (D5). É a biblioteca de referência do Node, sem dependências transitivas; o Node 24 não tem servidor WebSocket nativo.
- `@types/ws` 8.18.2 (dev): tipos do `ws`.
- O `LISTEN` usa o `pg` 8.23.1 que já estava no `packages/database` (nova função `criarConexaoDeEscuta`), sem pacote novo.

### Implementado

- **Módulo `notificacoes`** (schema `notificacoes`, migration `20261203220000_notificacoes_avisos`): tabela `aviso` (canal `CRM`, tipo, `leadId`, `eventoId`, único por evento+usuário). `Notificacoes.enviar(destino, modelo, dados)` filtra os destinatários pela visibilidade do lead (nova leitura pública `AlcanceDeLeads` do `atendimento`, mesma regra da fila e da ficha), grava os avisos (idempotente) e chama `TempoReal.publicar(usuarioId, {tipo, id})`.
- **Consumidores do outbox** (no worker, depois da transação do lead): `LeadAtribuido` → novo responsável; `PrazoEstourado` → responsável e gestores; `LeadNaReserva` → CEOs, gestor da jornada/conta e o dono da reserva; `LeadRecebido` de reenvio em lead GANHO/PERDIDO → responsável (`LEAD_REENVIADO`); `UsuarioDesativado` → sinal `desconectar`. Os manipuladores sem efeito do `atendimento` e da `captacao` saíram. Novo `combinarManipuladores` no worker: `UsuarioDesativado` roda o do `acesso` (revoga sessões no Clerk) e o do `notificacoes`, mesmo que um falhe.
- **Transporte (R4):** o worker publica `NOTIFY crm_tempo_real` só com `{usuarioId, tipo, id}`; a API mantém uma conexão dedicada de `LISTEN` (reconexão de 500 ms a 30 s; ao voltar, manda `ressincronizar` aos clientes). Falha do `NOTIFY` só vai ao log (ids e código).
- **WebSocket `/api/crm/v1/tempo-real`** no mesmo servidor HTTP: recusa query string e subprotocolo (token nunca na URL), confere `Origin` contra `CRM_ORIGENS_PERMITIDAS`, limita 10 conexões por IP (regra do `trust proxy`, IPv6 por /64) e 2000 no total; autenticação na primeira mensagem em até 5 s com o mesmo adaptador do Clerk e perfil ATIVO; fecha no `exp` do token salvo renovação; batimento de 30 s com ping/pong e releitura do perfil; mensagens até 8 KiB e 20 por 10 s; o servidor só manda `{tipo, id}`. `Identidade.verificarToken` passou a devolver `expiraEm` (do `exp`).
- **REST:** `GET /api/crm/v1/notificacoes/avisos` (só os de quem chama, paginado, `naoLidos`) e `POST /avisos/:id/lido` (aviso alheio → 404). **M8:** `GET /api/crm/v1/operacao/outbox/falhou`, só o CEO, sem payload e sem `ultimoErro`.
- **Correções herdadas da Tarefa E:** `Prazos.verificar` isola cada tarefa (try/catch; log só com `tarefaId` e código; resultado ganhou `falharam`). Na redistribuição manual de uma tarefa já alertada, `Distribuicao.redistribuir` **emite direto** um `PrazoEstourado` só para o novo responsável (`gestorIds: []`), na mesma transação; a marca da tarefa fica, e o verificador não alerta de novo os gestores.
- Contratos Zod 4 em `packages/contracts/src/notificacoes.ts` (avisos, outbox FALHOU e as mensagens do tempo real, com os códigos de fechamento).

### Validado

- Testes do mestre: `lead_atribuido_notifica_responsavel`, `prazo_estourado_notifica_gestor`, `falha_de_notificacao_nao_afeta_lead`. Foco nº 4: `websocket_recusa_token_na_url`, `websocket_sem_autenticacao_fecha_no_prazo`, `websocket_origem_fora_da_lista_recusada`, `desativar_usuario_fecha_conexoes`, `mensagem_tempo_real_sem_dado_pessoal`, `outbox_falhou_so_ceo_consulta`. Mais: visibilidade dos avisos, idempotência, reenvio em lead encerrado, token expirado/renovação, comandos e mensagens grandes, limite por IP e por mensagens, batimento com perfil inativo, `prazos_isolam_falha_por_tarefa`, `redistribuir_tarefa_ja_alertada_avisa_o_novo_responsavel`.
- PostgreSQL (`crm_teste`): repositório de avisos, consulta FALHOU sem payload, falha de aviso não trava os outros eventos do outbox, `NOTIFY` do worker chegando ao WebSocket e fechando no `desconectar`, reconexão do `LISTEN` com `ressincronizar` (conexão derrubada com `pg_terminate_backend`).
- RED por mutação em 14 pontos (cada mutação desfeita).
- `pnpm turbo run lint typecheck test build` 20/20 (api 377 testes em 41 arquivos, arquitetura verde); `pnpm audit --audit-level high` sem alta (1 moderada antiga).
- Docker: migration aplicada no `crm_dev`; `api` e `worker` reiniciados e saudáveis; conexão `LISTEN "crm_tempo_real"` ativa no `crm_dev`. Contra `127.0.0.1:3333`: origem de fora → 403; `?token=` → 400; sem autenticar → fecha 4001 em ~5 s; token inválido → 4401.

### NÃO validado

- Token real do Clerk no WebSocket do container (autenticação e renovação de verdade) e a tela do sino (Tarefas I/J).
- ~~Aviso de ponta a ponta no container com lead real~~ **Feito na validação da Tarefa J (04/12/2026):** o lead do roteiro gerou o aviso `LEAD_ATRIBUIDO` e o sino o listou depois de recarregar. A **entrega em tempo real no navegador continua NÃO validada** (ver Tarefa J).
- Vários processos de API (cada um escuta o `NOTIFY` e entrega só às suas conexões; funciona por desenho, não testado).
- Comportamento atrás do Cloudflare Tunnel (cabeçalhos de upgrade e `X-Forwarded-For`).
- BrowserOS neo: a tarefa não tem tela.

## 2026-12-03 — Fase 1, Tarefa G: trabalho no lead (T1.6)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa G. Sem dependência nova.

### Implementado

- **Visibilidade no servidor** (`dominio/visibilidade.ts`, `casos-de-uso/permissao-lead.ts`): CEO vê tudo; ATENDENTE vê os leads das filas da carteira dele (fora da reserva) e os de que é responsável; GESTOR_AFILIADOS vê a jornada AFILIADO; GESTOR_PARCEIRO vê só as contas da carteira e, sem conta, recebe `SEM_PERMISSAO`. Lead fora da visibilidade (ou inexistente) responde `NAO_ENCONTRADO`. Escrever exige ser CEO, gestor do escopo ou o responsável; quem só enxerga recebe `SEM_PERMISSAO`. `Etapas.mover` e `Distribuicao.redistribuir` passaram a usar as mesmas regras. As listas filtram no SQL (`ondeVisivel`) e são paginadas.
- **`Tarefas.concluir(tarefaId, proxima | encerramento)`**: trava lead → tarefa; lead aberto exige a próxima ação (descrição até 300, vencimento futuro até um ano) ou o encerramento (etapa GANHO/PERDIDO do mesmo funil); lead já encerrado não exige próxima. Auditoria `tarefa_concluida` só com ids.
- **Encerrar o lead fecha a tarefa:** mover para GANHO/PERDIDO cancela a tarefa aberta na mesma transação; reabrir exige `proxima` (a exclusão de etapa reabre pelo sistema com a tarefa "Retomar o atendimento (etapa excluída)"). `Prazos.processar` não alerta lead que não está ABERTO e cancela a tarefa que sobrou.
- **`Linha.do(leadId)`**: linha do tempo única, ordenada, com recebimento, reenvio, atribuição, redistribuição, etapa, nota e tarefa criada/concluída/cancelada (movimentos gravados em `atendimento.movimento_lead`).
- **Notas** (`atendimento.nota_lead`, até 2000 caracteres): nunca em log, evento, auditoria ou URL.
- **Fila de leads** (`ConsultaLeads.listar`) com os filtros da T1.7: jornada, conta, campanha, nicho, etapa, responsável, reserva, prazo estourado e morno; e a **ficha** (`ConsultaLeads.ficha`) com dados, atribuições, tarefa aberta e o aviso "possível mesmo contato" (o id do outro registro só se o leitor o enxerga; nunca funde). A leitura da ficha fica na auditoria (`lead_visualizado`).
- **`Tarefas.minhasDoDia(usuario, instante)`**: tarefas abertas do responsável até o fim do dia em America/Sao_Paulo, incluindo as vencidas.
- **REST** em `/api/crm/v1/atendimento`, com Clerk e `Cache-Control: no-store`: `GET /leads`, `GET /leads/:id`, `GET /leads/:id/linha-do-tempo`, `POST /leads/:id/notas`, `POST /tarefas/:id/concluir`, `GET /tarefas/minhas-do-dia`; `POST /leads/:id/etapa` aceita `proxima` (na entrega original a rota descartava o campo e a reabertura pela API sempre dava 400; corrigido na Correção 1). Contratos Zod 4 estritos em `packages/contracts/src/{tarefas,trabalho}.ts`.
- **Banco:** migration `20261203193342_atendimento_trabalho_no_lead` (`movimento_lead`, `nota_lead`, CHECKs, índice parcial de tarefas abertas por vencimento). O Prisma gerou um `DROP` da FK escrita à mão `contato_lead_mesma_jornada_fkey`; a linha foi trocada por um comentário e o checksum ajustado no `crm_dev`. **Correção 1:** a FK composta `(leadId, jornada)` passou a ser modelada no `schema.prisma` com o mesmo nome (migration `20261203210000_contato_lead_fk_composta_no_schema`: sai a FK simples redundante `contato_lead_leadId_fkey`, entra o índice único `(leadId, jornada)` exigido pelo Prisma). O diff do schema contra o banco ficou vazio, então o `migrate dev` não propõe mais derrubá-la. A FK foi conferida no `crm_dev` e no `crm_teste`.

### Validado

- Testes do mestre: `concluir_sem_proxima_em_lead_aberto_falha`, `lead_ganho_ou_perdido_nao_exige_proxima`, `linha_do_tempo_ordena_todos_os_tipos`, `atendente_nao_ve_lead_de_fila_alheia`, `minhas_tarefas_inclui_vencidas`, `gestor_parceiro_nao_ve_conta_fora_da_carteira`, `gestor_parceiro_sem_conta_recebe_sem_permissao`, `lead_alheio_responde_nao_encontrado`, `prazo_nao_alerta_lead_encerrado`; mais 3 de memória, 4 de PostgreSQL (filtros no SQL, conclusão concorrente, fuso) e 4 de HTTP (401, contratos, 404/403, corpos estritos, log sem dado pessoal).
- RED por mutação (cada uma desfeita) nos 9 testes do mestre e nos extras.
- Correção 1: `reabrir_pela_rota_de_etapa_exige_proxima_e_cria_tarefa` (HTTP: sem `proxima` → 400, com `proxima` → 200 e tarefa ABERTA) e `contato_lead_tem_fk_composta_para_lead_na_mesma_jornada` (PostgreSQL, `pg_constraint`), ambos com RED provado (rota sem repassar `proxima`; FK renomeada no `crm_teste` e restaurada).
- `pnpm turbo run lint typecheck test build` 20/20; api 343 testes em 36 arquivos (teste de arquitetura verde).
- Docker: migration aplicada no `crm_dev`; `api` e `worker` reiniciados e saudáveis; `curl` sem token em `/atendimento/leads` e `/atendimento/tarefas/minhas-do-dia` → 401.

### NÃO validado

- Nenhuma tela (a fila e a ficha no CRM vêm na Tarefa J); sem validação no BrowserOS neo.
- Endpoints não exercitados com token real do Clerk no container (só nos testes HTTP com identidade de teste).
- Desempenho da lista com volume real; a linha do tempo não é paginada (teto de 1000 itens por fonte).

## 2026-12-03 — Fase 1, Tarefa F: receber lead, a porta pública (T1.4)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa F. Sem dependência nova.

### Implementado

- **Módulo `captacao`** (`apps/api/src/modules/captacao/`, schema `captacao`): caso de uso `ReceberLead(comando{chaveFormulario, idempotencia, dados, atribuicao, aceite, antiRobo}) -> Resultado<{protocolo}, ErroCaptacao>`, recibos, idempotência, atribuição e o contador de limites. Fala com o `catalogo` (`ResolverChave`) e o `atendimento` (`EntradaDeLeads`) só pelos `index.ts`, por portas ligadas na composição; tudo numa unidade de trabalho.
- **Endpoint `POST /api/publico/v1/leads`** (D10), roteador próprio montado antes do CORS e do JSON do CRM: CORS de `CRM_ORIGENS_PUBLICAS` (só `POST`/`Content-Type`, sem credenciais; `Origin` fora da lista → 403), limite por IP antes de ler o corpo, corpo de 16 kB, esquema estrito, limite por chave, `201 {protocolo}`. Contrato documentado em `docs/09-contratos-api-e-seguranca.md` para o plan-007 do site.
- **Contratos Zod 4** em `packages/contracts/src/captacao.ts`: `dadosAfiliado` (espelho do `intakeSchema` do site, com `interesse{produto, origem:"seu-produto", em}`), `dadosEmpresa` (espelho do `contactSchema` do `/para-empresas`), `dadosComprador` (provisório até a Landing ter campos, Fase 5), `atribuicaoPublica` (`origem`, `utm{source,medium,campaign,content,term}`, `fbclid`, `gclid`, `landingId`), `aceitePublico`, `comandoReceberLead`, `TOKEN_ANTIROBO_DE_TESTE = "teste-local-ok"`.
- **Idempotência:** chave do cliente + SHA-256 do conteúdo canônico (sem o token anti-robô); trava consultiva por chave na transação. Mesmo conteúdo → mesmo protocolo; outro conteúdo → `CONFLITO` (409).
- **Chave:** inexistente, malformada ou inativa → a mesma resposta `CHAVE_INVALIDA` (400, "Formulário indisponível."), sem oráculo de chaves.
- **Anti-robô (D8):** porta `VerificadorAntiRobo`; `VerificadorAntiRoboDeTeste` aprova só `teste-local-ok` e lança fora de `development`/`test`. Hoje a composição de produção **lança e a API não sobe** (até o Turnstile).
- **Aceite (D13):** `aceite{versao}` obrigatório; `PENDENTE` recusado em `production` (`VALIDACAO`, `aceite.versao`). A versão fica no recibo.
- **Dedupe (D6) e aviso entre jornadas** no `atendimento` (`EntradaDeLeads.registrar`, na transação da captação): telefone só dígitos (10/11 dígitos ganham `55`), e-mail em minúsculas; trava consultiva por telefone e por e-mail. Mesma jornada e conta + telefone **ou** e-mail → histórico `REENVIO` do lead existente (sem lead novo nem nova distribuição). Senão: lead novo na etapa de entrada de `Funis.funilDe`, `Distribuicao.atribuir` com a fila da chave, contato e dados da jornada, histórico `RECEBIDO`, e aviso "possível mesmo contato" nos dois sentidos com qualquer outro registro do mesmo contato (outra jornada ou conta), sem fundir. No EMPRESA, o `contato` é detectado no servidor (e-mail ou telefone) e gravado no campo certo.
- **Eventos:** `LeadRecebido` (`reciboId`, `leadId`, `chaveId`, `jornada`, `contaId`, `ofertaId`, `novoLead`) no outbox, com manipulador sem efeito no worker até a Tarefa H; `LeadAtribuido`/`LeadNaReserva` vêm da distribuição. Auditoria `atendimento.lead_recebido`/`lead_reenviado` só com ids.
- **Config:** `CRM_TRUST_PROXY` passou a aceitar lista de proxies confiáveis (IP, CIDR, `loopback`/`linklocal`/`uniquelocal`; padrão `loopback,uniquelocal`); número (saltos) segue aceito em dev/test e é **recusado em produção** se > 0. Novas: `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP` (10), `CRM_PUBLICO_LIMITE_CHAVE` (300), `CRM_PUBLICO_JANELA_MS` (10 min). Declaradas em `turbo.json` e em `docs/11-ambiente-e-deploy.md`.
- **Banco:** migration `20261203154027_captacao_porta_publica`: schema `captacao` (`recibo`, `idempotencia`, `atribuicao`, `limite_envio` com chaves SHA-256); no `atendimento`, campos das tabelas `lead_afiliado`/`lead_empresa`/`lead_comprador`, `contato_lead` (CHECKs: ao menos um, telefone só dígitos, e-mail minúsculo; FK `(leadId, jornada)`), `historico_lead` e `possivel_mesmo_contato` (CHECK de registros distintos).

### Validado

- Testes do mestre: `reenvio_mesma_idempotencia_nao_duplica`, `mesma_idempotencia_conteudo_diferente_conflito`, `reenvio_mesma_jornada_e_conta_vira_historico`, `mesmo_telefone_outra_jornada_cria_outro_registro_com_aviso` (memória e PostgreSQL), `resposta_igual_para_contato_novo_ou_existente` (HTTP), `sucesso_so_apos_commit`, `interesse_morno_gravado_separado_da_frente`, `atribuicao_gravada`, `chave_invalida_ou_inativa_rejeitada` (caso de uso e HTTP), `antirobo_reprovado_rejeitado` (caso de uso e HTTP), `limite_excedido_retorna_codigo_LIMITE`.
- Da tarefa: `aceite_pendente_recusado_em_producao` (memória e composição real), `mesmo_email_telefone_diferente_vira_historico`, `contato_empresa_detecta_email_ou_telefone`, `adaptador_antirobo_de_teste_recusado_em_producao`, `porta_publica_nao_loga_dados_pessoais` (captura o log de sucesso, reenvio, validação, chave inválida, JSON malformado e falha interna), `cors_publico_recusa_origem_fora_da_lista`, `limite_usa_ip_do_forwarded_so_de_proxy_confiavel`; extras: limite por chave, corpo estrito/16 kB, `LeadRecebido` só com ids, esquema da jornada da chave, config de proxy e origens.
- PostgreSQL (`receber-lead.integracao.test.ts`): transação grava lead + contato + dados da jornada + tarefa + histórico + recibo + atribuição + idempotência + outbox; falha no meio (idempotência) não deixa nada; 3 envios simultâneos do mesmo contato → 1 lead e 3 recibos; mesma idempotência simultânea → 1 recibo, mesmo protocolo; contador de limite no PostgreSQL (incremento atômico e reinício da janela).
- RED por mutação (cada uma desfeita): sem dedupe, sem anti-robô, sem comparar hash, sem idempotência, sem aviso, contato de empresa sempre telefone, PENDENTE aceito, log do corpo, log do erro com o corpo, IP lido direto do cabeçalho, sem recusa de origem, sem limite, sem trava de contato e sem trava de idempotência no PostgreSQL → os testes correspondentes falham.
- `pnpm turbo run lint typecheck test build` 20/20; api 318 testes em 32 arquivos (teste de arquitetura verde); `pnpm audit --audit-level high` sem alta (1 moderada já existente).
- Docker: migration aplicada no `crm_dev` pelo host; `api` e `worker` reiniciados e saudáveis. `curl` real em `127.0.0.1:3333/api/publico/v1/leads`: chave inexistente → 400 `CHAVE_INVALIDA`; token errado → 400 `antiRobo`; `Origin` fora da lista → 403; preflight de fora sem cabeçalhos CORS; corpo extra → 400; `GET` → 404; contador gravado em `captacao.limite_envio`; o log do container não tem o nome enviado.

### Não validado

- ~~Nenhum lead foi recebido de ponta a ponta no container~~ **Feito na Tarefa J (04/12/2026):** `curl` na porta pública → 201 com protocolo, e o lead apareceu atribuído ao CEO na fila de teste, com prazo. Texto original: no `crm_dev` não havia fila com atendente ativo (só a reserva; os atendentes estão inativos), e ativar uma chave exigiria criar fila e carteira de teste no banco de desenvolvimento. Fica para a validação com o site (T1.10) ou com autorização para montar uma fila EXEMPLO FICTÍCIO no `crm_dev`.
- `.env.example` **não** foi atualizado: o arquivo está bloqueado para agentes. O responsável precisa acrescentar os nomes `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE` e `CRM_PUBLICO_JANELA_MS` (sem valores). Para o site (plan-007) enviar pelo proxy, `CRM_ORIGENS_PUBLICAS` precisa conter a origem do site (o proxy repassa o `Origin`).
- Turnstile (adaptador real) não existe: a API de produção não sobe até ele entrar (D8).
- O `servico` do EMPRESA não é conferido contra a oferta da chave (D12: o site escolhe a chave pelo serviço); o `landingId` não é conferido contra o catálogo.
- `COMPRADOR_PARCEIRO` usa um esquema provisório (nome, telefone/e-mail, respostas) até a Landing ter campos configuráveis (Fase 5).

## 2026-12-03 — Fase 1, Tarefa E: distribuição, prazos e alertas (T1.5)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa E. Sem dependência nova.

### Implementado

- **Rodízio dentro da carteira** (`dominio/rodizio.ts`, `casos-de-uso/distribuicao.ts`): ponteiro por fila na tabela `atendimento.rodizio_fila`, criado na primeira vez e travado com `SELECT … FOR UPDATE` na mesma transação da atribuição; o próximo é o primeiro disponível depois do ponteiro, na ordem da carteira. Só recebe quem `Filas.atendentesDisponiveis` devolve (membro da carteira, ATIVO, apto às contas, interruptor ligado, dentro do horário dele).
- **`Distribuicao.atribuir(tx, lead, instante, {requestId?})`**, na transação de quem chama (a captação, Tarefa F): grava o lead com responsável, cria a tarefa `PROXIMA_ACAO` inicial, audita e registra os eventos. Fila INATIVA, sem configuração, que não cobre mais a jornada/conta do lead (defesa em profundidade) ou sem ninguém disponível → **`FilaReserva`**, com o CEO da carteira da reserva **sem filtro de disponibilidade nem horário**; sem CEO ativo, o lead fica na reserva sem dono e o alerta sai mesmo assim (nunca recusado).
- **Vencimento útil:** prazo de primeiro contato da fila de origem por `Horario.somarPrazoUtil` (sem configuração na origem, o da reserva; sem nenhuma, vence no instante, para o alerta sair).
- **Eventos (só ids e enums):** `LeadAtribuido` (`leadId`, `responsavelId`, `filaUsada`, `jornada`, `contaId`, `motivo` ATRIBUICAO_INICIAL | REDISTRIBUICAO_MANUAL | REDISTRIBUICAO_AUTOMATICA, `responsavelAnteriorId`, `atorId`); `LeadNaReserva` (`leadId`, `filaId`, `filaReservaId`, `responsavelId`, `jornada`, `contaId`, `motivo` NINGUEM_DISPONIVEL | FILA_FORA_DE_OPERACAO, `gestorIds`); `PrazoEstourado` (`tarefaId`, `leadId`, `responsavelId`, `filaId`, `naReserva`, `jornada`, `contaId`, `vencimento`, `gestorIds`). Gestores a alertar: todo CEO ativo, o gestor de afiliados nos leads AFILIADO e o gestor de parceiro com a conta na carteira. O worker tem manipuladores sem efeito para os três até a Tarefa H.
- **`Prazos.verificar(instante)`** (`casos-de-uso/prazos.ts`): uma transação por tarefa vencida; trava lead → tarefa, confere de novo, grava a marca `prazoEstouradoEm` e emite `PrazoEstourado` **uma vez por tarefa**. Registrado no **worker** pelo pg-boss (`atendimento.prazos.verificar`, `* * * * *`, política `exclusive`: sem passadas sobrepostas) via `registrarTarefasAtendimento`.
- **Redistribuição automática por fila, desligada por padrão** (`fila.autoRedistribuir`; a reserva não liga, CHECK no banco): ao estourar o prazo, passa o lead ao próximo disponível da carteira (nunca o atual), cancela a tarefa vencida e abre outra igual com prazo novo. Rota do CEO `PUT /atendimento/filas/:id/auto-redistribuicao {ligada}`; `autoRedistribuir` na resposta da fila.
- **`Distribuicao.redistribuir(leadId, novoResponsavelId, gestor, {requestId})`:** CEO; gestor de afiliados em lead AFILIADO; gestor de parceiro só nas contas dele (os demais: `NAO_ENCONTRADO`, ou `SEM_PERMISSAO` para quem já vê o lead). Alvo: membro ATIVO da carteira da fila do lead, apto às contas, ou o CEO ativo (vai para a reserva). Lead encerrado ou mesmo responsável → `CONFLITO`. Histórico: auditoria `lead_redistribuido` + `LeadAtribuido`; a tarefa aberta continua a mesma. Rota `POST /atendimento/leads/:id/responsavel {responsavelId}`.
- **Banco:** migration `20261203151818_atendimento_distribuicao_prazos`: `fila.autoRedistribuir`, `lead.filaId` (FK para `fila`) e `lead.naReserva`, tabelas `rodizio_fila` e `tarefa` (enums `TipoTarefa`, `EstadoTarefa`), índice único parcial "uma tarefa ABERTA por lead", índice parcial das abertas sem alerta por vencimento, CHECKs de encerramento e descrição.
- **Correções herdadas das revisões:** (1) `Etapas.mover` para a etapa atual responde `CONFLITO` antes de travar a etapa (evita 40P01 com a exclusão de etapa); (2) `travarFunil` e `travarFila` passaram a `FOR NO KEY UPDATE` (edições do CEO não bloqueiam a gravação de leads, que pega `FOR KEY SHARE`); (3) o batimento do worker só sai com o pg-boss em operação (evento `stopped`), e a recuperação por `docker compose restart worker` ficou documentada em `docs/11-ambiente-e-deploy.md`; (4) o log "falha ao iniciar a fila" leva o `codigo` do PostgreSQL (sem mensagem); (5) no teste do pg-boss, a janela de `esperarComecoDeMinuto` caiu para 30 s e a limpeza do `afterEach` ficou em `try/finally` com `allSettled`.

### Validado

- Testes do mestre (memória, `test/atendimento/distribuicao.test.ts`): `rodizio_alterna_entre_disponiveis_da_carteira` (A, B, A, B), `atendente_fora_da_carteira_nunca_recebe`, `ninguem_disponivel_vai_para_reserva_e_alerta_gestor`, `lead_as_22h_de_sabado_prazo_comeca_segunda_8h` (vencimento segunda 8h30 com o EXEMPLO FICTÍCIO 8h–18h seg–sex, 30 min), `prazo_estourado_alerta_atendente_e_gestor`, `auto_redistribuicao_desligada_nao_move`, `auto_redistribuicao_ligada_move_para_proximo`, `redistribuir_preserva_historico`; mais fila inativa/fora do destino, sem CEO ativo, segunda distribuição recusada, permissões da redistribuição e gestor de afiliados.
- PostgreSQL (`distribuicao.integracao.test.ts`): `rodizio_concorrente_nao_repete_atendente` (2 e depois 6 leads simultâneos, cada um na sua transação: atendentes diferentes, 3/3), `prazo_estourado_emitido_uma_vez` (dois verificadores simultâneos + uma passada depois: 1 evento, marca gravada), falha de quem chama desfaz lead, tarefa, ponteiro e outbox, índice único de tarefa aberta, redistribuição automática e manual. HTTP (`rotas-distribuicao.test.ts`): 401, 403, 400, 404, 200, log sem id cru. Worker (`tarefas-worker.test.ts`) e a correção 1 (`funis.test.ts`).
- Mutações (cada uma desfeita): ponteiro sem `FOR UPDATE` → o teste concorrente falha (`[6]` em vez de `[3, 3]`); verificador sem reconferir a marca → 2 eventos; rodízio sem ponteiro, destino não conferido, vencimento sem horário útil, marca não gravada, opção automática ignorada, permissão ou carteira da redistribuição ignoradas, disponibilidade ignorada, retorno antecipado do `mover` removido → os testes correspondentes falham.
- `pnpm turbo run lint typecheck test build` 20/20; api 283 testes em 29 arquivos; teste de arquitetura verde.
- Docker: migration aplicada no `crm_dev` (host) e `api`/`worker` reiniciados e saudáveis; no `crm_dev`, `infra_fila.schedule` tem `atendimento.prazos.verificar | * * * * * | America/Sao_Paulo`, fila `exclusive`, e os jobs aparecem `completed` a cada minuto.

### Não validado

- Nenhum lead real passou pela distribuição no container (a porta pública é a Tarefa F); rotas novas sem token real do Clerk.
- A ordem de travas entre o verificador (lead → tarefa → ponteiro) e a conclusão de tarefas da Tarefa G está só documentada (`portas-distribuicao.ts`); a Tarefa G precisa seguir lead → tarefa.
- O comportamento do `stopped` do pg-boss derrubando o batimento não foi provocado de verdade (só raciocínio sobre o evento).
- Feriados não entram no horário útil.

### Correção 1 (revisão)

- `gestoresDoLead`, `primeiroCeoAtivo` e `RepositorioUsuarios.listar` passam a receber a `tx`: toda leitura de `atribuir`, `redistribuir` e `Prazos.processar` usa a conexão da transação que segura as travas (antes, uma conexão extra do pool podia esgotá-lo sob carga).
- `criarClientePrisma(url, {maxConexoes, esperaConexaoMs})` para limitar o pool em teste.
- Testes: unitário que falha se alguma porta for chamada sem `tx`; integração com pool de 1 conexão (reserva, reserva sem CEO na carteira, rodízio, verificador e redistribuição manual). RED comprovado por mutação nos três pontos. `pnpm turbo run lint typecheck test build` 20/20; api 285 testes.

## 2026-12-03 — Fase 1, Tarefa D: funis e etapas (T1.3)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa D.

### Implementado

- **Funil e etapa** no módulo `atendimento` (arquivos próprios: `dominio/funil.ts`, `lead.ts`, `eventos.ts`, `metricas.ts`; `casos-de-uso/funis.ts`, `etapas.ts`, `gerenciar-funis.ts`, `permissao-lead.ts`, `portas-funis.ts`; `adaptadores/repositorio-funis-prisma.ts`, `campanhas-por-catalogo.ts`; `entrada/rotas-funis.ts`).
  - `categoriaBase` obrigatória (`NOVO`, `EM_ANDAMENTO`, `GANHO`, `PERDIDO`); todo funil mantém ao menos uma etapa `NOVO` (a de entrada), nomes únicos no funil, até 30 etapas.
  - Funil `PADRAO` único (id fixo) e funis próprios por conta ou por campanha, **copiados do padrão**. Precedência `Funis.funilDe({contaId, campanhaId?})`: campanha > conta > padrão (o da campanha só vale se for da mesma conta; a conta da campanha vem do catálogo pela porta `CampanhasDoCatalogo`).
  - Só o CEO configura (capacidade nova `funis.configurar`): criar funil próprio, renomear, excluir funil próprio sem leads (o padrão não sai), criar, alterar (nome, ordem, categoria, aprovar = tirar `EXEMPLO FICTÍCIO`) e excluir etapa. Trocar a categoria de etapa com leads é recusado.
  - **Excluir etapa com leads exige destino** do mesmo funil; os leads são movidos, auditados e geram `EtapaAlterada`, tudo na mesma transação. Destino PERDIDO exige motivo.
- **Esqueleto do lead** (decisão do controlador): tabela base `atendimento.lead` (jornada, conta, oferta, campanha?, nicho?, funil, etapa, responsável?, motivo de perda?, datas) e `lead_afiliado`, `lead_empresa`, `lead_comprador` só com a chave. Estado (aberto/ganho/perdido) derivado da categoria da etapa. Nenhum endpoint cria lead; `novoLead(dados, funil, relogio)` põe o lead na primeira etapa `NOVO` (para a Tarefa E).
- **`Etapas.mover(leadId, etapaId, ator, motivo?, {requestId, tx?})`:** só dentro do funil do lead; perder sem motivo → `VALIDACAO` (`campo: motivo`); grava lead + auditoria + `EtapaAlterada` no outbox na mesma transação (payload só ids, jornada e categorias; o motivo fica só no lead). Quem move: CEO ativo ou o responsável que trabalha leads da conta (`podeMexerNoLead`, ponto de extensão da Tarefa G); os demais recebem `NAO_ENCONTRADO`. Travas: lead `FOR UPDATE`, etapa destino `FOR SHARE` (contra exclusão concorrente).
- **Métricas:** `agruparPorCategoriaBase` (função pura) e `Funis.metricasPorCategoria({contaId?, jornada?})`, sempre uma linha por jornada, nunca somadas entre jornadas (para a Tarefa K).
- **Worker:** manipulador sem efeito para `EtapaAlterada` (`criarManipuladoresAtendimento`), para o evento não virar `FALHOU` por falta de consumidor.
- **API** (`/api/crm/v1/atendimento`, contratos em `packages/contracts/src/funis.ts`): CEO — `GET/POST /funis`, `GET/PATCH/DELETE /funis/:id`, `POST /funis/:id/etapas`, `PATCH /funis/:id/etapas/:etapaId`, `POST /funis/:id/etapas/:etapaId/excluir` (corpo com destino e motivo); quem trabalha leads — `POST /leads/:id/etapa`. Permissão antes da validação; corpos estritos.
- **Banco:** migration `20261203150509_atendimento_funis_leads` (enums `CategoriaBaseEtapa` e `EscopoFunil`; tabelas `funil`, `etapa`, `lead`, `lead_afiliado`, `lead_empresa`, `lead_comprador`). FK composta `(etapaId, funilId)` garante a etapa do funil do lead; FK `(leadId, jornada)` + CHECK prende cada tabela de jornada à própria jornada; CHECK de escopo; índices únicos parciais (um padrão, um por conta, um por campanha).
- **Seed:** versão 2 do seed do atendimento cria o funil padrão (id fixo, etapas de ids fixos marcadas **EXEMPLO FICTÍCIO**: Novo, Em contato, Qualificado, Ganho, Perdido) só se ele não existe, em qualquer ambiente e mesmo sem CEO; etapas que o CEO excluiu não voltam. A reserva segue como antes.

### Validado

- Testes de aceitação (nomes do mestre) em `test/atendimento/funis.test.ts`: `etapa_sem_categoria_invalida`, `perder_sem_motivo_falha`, `funil_proprio_tem_precedencia_sobre_padrao`, `excluir_etapa_com_leads_exige_destino`, `metricas_agrupam_por_categoria_base`; mais permissões, movimento fora do funil, categoria com leads e seed.
- PostgreSQL (`funis.integracao.test.ts`): seed e precedência com o catálogo real, mover/perder/excluir com destino, outbox sem o motivo, FKs e CHECKs recusando etapa de outro funil e jornada trocada, métricas por SQL. HTTP: `rotas-funis.test.ts` (401, 403 para não CEO, fluxo do CEO, 404 para quem não é responsável, log sem id cru nem motivo).
- Mutações (cada uma desfeita): categoria ignorada, motivo ignorado, precedência de campanha ou de conta ignorada, destino não exigido e soma entre jornadas → os testes correspondentes falham.
- `pnpm turbo run lint typecheck test build` 20/20; api 259 testes em 25 arquivos; teste de arquitetura verde.
- Docker: migration aplicada no `crm_dev`; o `api` registrou "funil padrão criado (etapas EXEMPLO FICTÍCIO…)" e, no restart seguinte, "seed versão 2 já aplicado"; `GET /atendimento/funis` sem token → 401; serviços saudáveis.

### Não validado

- Rotas com token real do Clerk contra o container; tela (Tarefa I).
- Concorrência (mover × excluir etapa, mover × trocar categoria) só por raciocínio sobre `FOR UPDATE`/`FOR SHARE`, sem teste concorrente.
- As etapas do funil padrão são EXEMPLO FICTÍCIO até a gestão aprovar.

## 2026-12-03 — Fase 1, Tarefa C, correção 1: troca de contas com chave ativa

- **Problema (revisão da tarefa):** a sequência desativar → trocar as contas → reativar deixava uma chave ATIVA da conta X apontando para uma fila só da conta Y. Resultado: lead de um parceiro na carteira de outro (regra 4).
- **Correção:**
  - `GerenciarFilas.alterar` recusa com `CONFLITO` (`detalhes.campo = "contas"`), em qualquer estado da fila, a troca de contas que deixe sem cobertura alguma chave ATIVA da fila (mesma conta e mesma jornada; a jornada da fila não muda depois de criada).
  - O atendimento pergunta ao catálogo pela porta nova `ChavesDoCatalogo.ativasDaFila`. O adaptador é `ChavesPorCatalogo`, sobre `RepositorioCatalogo.chavesAtivasDaFila`, ligado na composição. O atendimento não lê tabelas do catálogo.
  - `Filas.temResponsavelAtivo` com `tx` agora trava a linha da fila: a ativação da chave e a troca de contas ou a remoção de membros se serializam.
- **Validado:**
  - `trocar_contas_de_fila_com_chave_ativa_da_conta_removida_conflita` e `trocar_contas_sem_chave_afetada_e_permitido` (memória) e `…_no_postgres` (ponta a ponta com o catálogo real);
  - mutação (checagem desligada) → os dois testes de conflito falham;
  - `pnpm turbo run lint typecheck test build` 20/20, api 244 testes.
- **Não validado:** a corrida concorrente (ativação × troca) só por raciocínio sobre o `FOR UPDATE`, sem teste de concorrência. A Tarefa E revalida `filaAtendeDestino` na captura (defesa em profundidade).

## 2026-12-03 — Fase 1, Tarefa C: filas, carteiras, disponibilidade e horários (T1.2)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa C.

### Implementado

- **Módulo `atendimento`** (`apps/api/src/modules/atendimento/`, camadas `dominio`, `casos-de-uso`, `adaptadores`, `entrada`, `testes`; schema `atendimento`). Nesta tarefa, só a parte de filas; funis, leads, tarefas e linha do tempo entram nas Tarefas D, E e G.
  - `Fila` (jornada + contas do catálogo, sem FK entre módulos), `Carteira` (membros, em ordem de entrada: a ordem do rodízio da Tarefa E), interruptor de disponibilidade do atendente, horário de trabalho por atendente, horário de atendimento por fila e prazo de primeiro contato por fila.
  - **D4 (sem padrão):** fila nasce INATIVA, sem horário e sem prazo; `ativar` sem horário ou sem prazo → `CONFLITO` com `detalhes.campo` (`horario` / `prazoPrimeiroContatoMin`). Atendente nasce com o interruptor desligado e sem horário. CHECK no banco: fila ATIVA só com os dois.
  - **Horário útil:** grade semanal em minutos locais (`dia` 0 = domingo … 6 = sábado, início incluído, fim excluído, até 28 intervalos, sem sobreposição; na API em "HH:MM", fim pode ser "24:00"). Cálculo puro no domínio (`somarPrazoUtilNaGrade`, `proximoInstanteUtilNaGrade`, `dentroDaGrade`) sobre a interface `Fuso`; o adaptador `FusoSaoPaulo` usa `date-fns` + `@date-fns/tz` com `America/Sao_Paulo`. Instantes em UTC. Feriados fora do escopo.
  - **`FilaReserva`** única (id fixo `5eed000c-…-000000000001`, índice único parcial no banco), sem jornada e sem contas, carteira só com CEO ativo, nunca fica sem CEO e não se desativa. Criada pelo seed.
  - **Interfaces para as próximas tarefas:** `Filas.atendentesDisponiveis(filaId, instante, tx?) -> Usuario[]` (ativo no `acesso`, pode atender as contas da fila, interruptor ligado e dentro do horário dele; fila fora de operação → `[]`), `Filas.temResponsavelAtivo(filaId, destino?, tx?)`, `Filas.reserva()`, `Horario.proximoInstanteUtil(filaId, instante)`, `Horario.somarPrazoUtil(filaId, inicio, duracaoMin) -> vencimento`.
- **Catálogo ligado ao real:** a porta `VerificadorDeFila.temResponsavelAtivo` ganhou `destino {jornada, contaId}` (a chave informa as suas). O adaptador `VerificadorDeFilaPorAtendimento` exige fila operando (ATIVA, horário e prazo), mesma jornada da chave, conta da chave entre as da fila e ao menos um membro ATIVO que pode atender as contas e tem horário de trabalho. `VerificadorDeFilaFechado` saiu; `criarComposicaoCatalogo` usa o real por padrão e o `server.ts` passa o da composição do atendimento.
- **Acesso:** capacidade nova `filas.configurar` (só CEO). O `atendimento` usa o `acesso` só pelo `index.ts` (repositório de usuários, `exigir`, `CAPACIDADES_POR_PERFIL`); gestor de parceiro só entra (e só fica disponível) em fila cujas contas estão todas na carteira dele. Usuário desativado sai do rodízio na hora (o estado é relido a cada consulta).
- **API** (`/api/crm/v1/atendimento`, contratos em `packages/contracts/src/atendimento.ts`): CEO — `GET/POST /filas`, `PATCH /filas/:id`, `PUT /filas/:id/horario`, `PUT /filas/:id/prazo`, `POST /filas/:id/ativar|desativar`, `GET/POST /filas/:id/membros`, `DELETE /filas/:id/membros/:usuarioId`, `GET /atendentes/:usuarioId`, `PUT /atendentes/:usuarioId/horario`; atendente — `GET /eu` e `PUT /eu/disponibilidade` (o alvo é a sessão; corpo estrito, sem id). Permissão antes da validação; auditoria `atendimento.*` na mesma transação, metadados só com ids e números.
- **Banco:** migration `20261203144328_atendimento` (tabelas `fila`, `fila_conta`, `fila_membro`, `atendente`, `seed_aplicado`; CHECKs de reserva × jornada, prazo 1–10080, grade não vazia, fila ativa configurada; índice único parcial da reserva). Sem divergência no `migrate dev` seguinte.
- **Seed** (`SemearAtendimento`, CLI `semear-atendimento`, rodado pelo `docker/dev/iniciar.sh` depois do seed do catálogo, sem derrubar a subida): só a fila reserva, com o CEO ativo mais antigo; sem CEO, espera e não grava a marca; marca `atendimento.seed_aplicado` por versão, sob advisory lock. Valores EXEMPLO FICTÍCIO (8h–18h seg–sex, 30 min) e ativação só quando `NODE_ENV` não é `production`. Não usa o catálogo (decisão do controlador sobre os ids do `crm_dev`) nem cria pessoas.

### Dependências novas

- `date-fns` 4.4.0 e `@date-fns/tz` 1.5.0 (exatas, só em `apps/api`): o horário útil precisa converter instantes UTC para dia/hora de `America/Sao_Paulo` sem depender do fuso do servidor; o `TZDate` e o contexto `in: tz(...)` do date-fns 4 fazem isso com a base IANA do runtime. Ficam presas ao adaptador `FusoSaoPaulo` (o domínio não as importa).

### Validado

- TDD: os testes do `atendimento` falharam primeiro (`Cannot find module '../../src/modules/atendimento/index.js'`) e passaram depois. Mutações, cada uma desfeita: ignorar o interruptor → falha `indisponivel_por_interruptor`; ignorar o horário do atendente → `indisponivel_fora_do_horario_dele`; ativar sem prazo → `fila_sem_prazo_nao_ativa`; ativar sem horário → `fila_sem_horario_nao_ativa`; `podeAtender` sempre verdadeiro → `usuario_desativado_sai_do_rodizio` e mais dois; fuso UTC → `prazo_util_atravessa_fim_de_semana`, `horario_usa_fuso_sao_paulo` e mais cinco; ignorar jornada/conta da chave → `tem_responsavel_ativo_confere_jornada_e_conta_da_chave`.
- Testes com os nomes do mestre: `indisponivel_por_interruptor`, `indisponivel_fora_do_horario_dele`, `prazo_util_atravessa_fim_de_semana` (sex 17h50 + 30 min, 8h–18h seg–sex → seg 8h20), `fila_sem_prazo_nao_ativa`; e `fila_sem_horario_nao_ativa`, `usuario_desativado_sai_do_rodizio`, `horario_usa_fuso_sao_paulo`. Mais: grade inválida, intervalos partidos e na meia-noite, prazo de várias semanas, só CEO configura (4 atores × 12 operações e ator sem forma de usuário), atendente só no próprio interruptor, gestor de parceiro e carteira, reserva (seed, sem CEO, só CEO, último CEO, não desativa), HTTP (401, 403 nas 13 rotas para 3 perfis, fluxo completo, 400 sem eco, 404, log com o modelo da rota), contrato do repositório (memória e Prisma), ativação de chave ponta a ponta no PostgreSQL com o verificador real, chave de outra jornada recusada, seed concorrente sem duplicar, CHECKs do banco, CLI.
- `pnpm turbo run lint typecheck test build`: **20/20 tarefas**; api **241 testes em 22 arquivos** (eram 185 em 17), teste de arquitetura verde com o módulo novo.
- Docker: migration aplicada no `crm_dev` (`migrate:dev` no host); `docker compose restart api` → "Atendimento semeado (versão 1): 1 fila reserva criada (horário e prazo EXEMPLO FICTÍCIO)."; segundo restart → "seed versão 1 já aplicado". `restart worker` para instalar a dependência nova no volume dele. Os quatro serviços saudáveis; `GET /api/crm/v1/atendimento/filas` sem token → 401.

### Não validado / observações

- Rotas do atendimento com token real do Clerk contra o container (só com identidade de teste); a tela de filas é da Tarefa I.
- Desativar uma fila não desativa as chaves ATIVAS que apontam para ela: a Tarefa E (distribuição) precisa tratar fila fora de operação como "ninguém disponível" (vai para a reserva). O mesmo vale para a reserva ainda INATIVA em produção (sem horário/prazo até o CEO configurar).
- "Responsável ativo" para ativar chave = membro ATIVO, apto às contas e com horário de trabalho configurado; o interruptor do momento não conta (decisão desta tarefa, para o CEO poder ativar fora do expediente). Revisar se o usuário quiser exigir o interruptor ligado.
- Fila não tem remoção (leads da Tarefa F vão apontar para ela). Feriados fora do cálculo (pendência do plano).

## 2026-12-03 — Fase 1, Tarefa B, correção 1: identidade do seed do catálogo

Achado da revisão: o seed identificava os itens pelo nome e rodava a cada subida do `api`. Se o CEO renomeasse a conta "Mosaico" ou uma oferta, ou removesse uma chave semeada nunca ativada, a próxima subida recriava tudo (inclusive uma segunda conta INTERNA). Um nome repetido com outra jornada devolvia `CONFLITO` e, com `set -eu`, o container `api` não subia.

### Implementado

- **Ids fixos:** cada item do `CATALOGO_INICIAL` tem um UUID constante (`5eed000G-0000-4000-8000-NNNNNNNNNNNN`; conta Mosaico, 7 ofertas, 7 chaves e 5 parceiros). O seed só insere o que não existe pelo id; nunca atualiza nem recria pelo nome.
- **Marca por versão:** tabela `catalogo.seed_aplicado(versao, aplicadoEm)` (migration `20261203130714_catalogo_seed_aplicado`), gravada na mesma transação do seed. `VERSAO_SEED_CATALOGO = 1`. Com a marca presente, o seed não faz nada; renomear ou remover um item semeado nunca é desfeito. Mudar o conteúdo do seed exige subir a versão.
- **Conflito de nome não é erro:** se o nome de um item do seed já está em uso por outro item (criado pelo CEO antes), o item é ignorado e informado; filhos de uma conta ignorada também. O seed devolve `{versao, jaAplicado, criados, ignorados}` e a CLI imprime só contagens e nomes do catálogo (nunca valor de chave nem dado pessoal).
- **`docker/dev/iniciar.sh`:** uma falha do seed vira aviso no log e a API sobe mesmo assim.
- Docs: `AGENTS.md` e `docs/11-ambiente-e-deploy.md` (seed uma vez por versão, não fatal).

### Validado

- Testes: `seed_usa_ids_fixos`, `seed_nao_recria_item_renomeado`, `seed_nao_recria_item_removido`, `seed_conflito_de_nome_nao_derruba_subida` (casos de uso em memória e CLI, saída 0); no PostgreSQL, `seed_nao_recria_item_renomeado_nem_removido`, `seed_sem_marca_identifica_por_id_e_ignora_conflito_de_nome` (sem a marca, a conta renomeada é achada pelo id e a oferta recriada pelo CEO com o mesmo nome e outra jornada é ignorada, sem erro) e `marca_do_seed_por_versao` (contrato memória e Prisma). `seed_e_idempotente` e `seed_concorrente_nao_duplica` seguem verdes.
- `pnpm turbo run lint typecheck test build`: 20 tarefas verdes.
- Docker: `docker compose restart api` duas vezes. A primeira aplicou a migration e o seed: o `crm_dev` já tinha os itens da versão anterior (ids aleatórios), então criou 0 e listou os 13 nomes como ignorados, gravando a marca; a segunda imprimiu "seed versão 1 já aplicado". Saúde `{"status":"ok"}` nas duas.

### Não validado / observações

- O `crm_dev` local continua com os itens antigos de ids aleatórios (não apagamos dados sem aprovação). Nada depende dos ids fixos hoje; quem quiser o catálogo com os ids novos pode recriar o banco de desenvolvimento com aprovação.

## 2026-12-03 — Fase 1, Tarefa B: catálogo mínimo e chaves de formulário (T1.1)

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa B.

### Implementado

- **Módulo `catalogo`** (`apps/api/src/modules/catalogo/`, camadas `dominio`, `casos-de-uso`, `adaptadores`, `entrada`, `testes`): `Conta` (`INTERNA`/`PARCEIRO`, `nivelPortal` nulo até o CEO escolher; a INTERNA nunca tem portal), `Oferta` (jornada imutável; INTERNA só `AFILIADO`/`EMPRESA`, PARCEIRO só `COMPRADOR_PARCEIRO`; `aquisicao` ATIVA/PASSIVA só em `EMPRESA`), `Campanha`, `Nicho`, `Landing` (`subdominio` validado como rótulo DNS, chave da mesma conta; `configMedicao` fica para a Fase 5) e `ChaveFormulario` (jornada e conta copiadas da oferta, `INATIVA`/`ATIVA`, `filaId` sem chave estrangeira para o `atendimento`).
- **Valor da chave:** `cf_` + 24 bytes de `crypto.getRandomValues` em base64url, gerado pelo servidor, único no banco; nunca entra na auditoria nem no log (só o CEO o vê na API).
- **Casos de uso:** `GerenciarContas/Ofertas/Campanhas/Nichos/Landings/Chaves` (listar paginado, criar, alterar, remover), `AtivarChave` (`Catalogo.ativarChave(ator, chaveId)`), `ResolverChave` (`Catalogo.resolverChave(valor, tx?)` → `{chaveId, jornada, contaId, ofertaId, campanhaId, nichoId, filaId}` ou `CHAVE_INVALIDA`/`CHAVE_INATIVA`) e `SemearCatalogo`. Toda escrita é auditada na mesma transação (`catalogo.*`). Remover com dependentes é `CONFLITO`; chave que já foi ativada não é removida (fica no histórico); trocar a fila de chave ativa é `CONFLITO`.
- **Porta `VerificadorDeFila.temResponsavelAtivo(filaId, tx?)`:** a composição usa `VerificadorDeFilaFechado` (sempre `false`) até a Tarefa C ligar o real; ou seja, hoje nenhuma chave ativa fora dos testes. Autorização pela porta `AutorizacaoCatalogo`, ligada ao `Acesso.exigir(…, "catalogo.configurar")` (só CEO ativo; ator que não é usuário é negado).
- **Códigos de erro novos** no kernel e na API: `FILA_SEM_RESPONSAVEL` (409), `CHAVE_INVALIDA` (400), `CHAVE_INATIVA` (409). O `envelope.ts` ganhou uma checagem de tipos que quebra o typecheck se os códigos do kernel e da API divergirem.
- **API:** `/api/crm/v1/catalogo/{contas,ofertas,campanhas,nichos,landings,chaves}` (GET paginado com filtros, POST, PATCH `/:id`, DELETE `/:id`) e `POST /chaves/:id/ativar|desativar`. Só CEO (403 antes de validar o corpo). Corpos estritos (`jornada`, `valor` e `estado` da chave são recusados). Contratos Zod em `packages/contracts/src/catalogo.ts`. As rotas do `/api/crm/v1` passaram a ficar num roteador só, com uma autenticação.
- **Banco:** schema `catalogo` (migration `20261203125703_catalogo`), chaves estrangeiras `RESTRICT`, unicidade de nomes, rótulos, subdomínio e valor, e CHECKs: nível de portal válido, conta INTERNA sem portal, aquisição só em `EMPRESA`, chave ATIVA com fila e data, nicho só com campanha.
- **Seed idempotente** (`CATALOGO_INICIAL`; CLI `pnpm --filter @mosaico-crm/api semear-catalogo`, que o container `api` roda depois do `migrate deploy`): conta INTERNA "Mosaico" com "Renda Mosaico" (AFILIADO), os cinco serviços (EMPRESA, aquisição OFICIAL do `docs/MARCA.md` §2) e "Ainda não sei" (EMPRESA, D12); contas PARCEIRO Canella & Santos, AVENOS, Free Automóveis, Rádio 88 FM e Bravite Tech, sem nenhum outro dado; uma chave por oferta da Mosaico (6 EMPRESA + 1 AFILIADO), INATIVA e sem fila. Identidade e regras de reexecução corrigidas na "Correção 1" acima (ids fixos e marca por versão).
- **Docs:** `AGENTS.md` (estado e comando do seed) e `docs/11-ambiente-e-deploy.md` (seed na subida da API).

### Dependências novas

- Nenhuma.

### Validado

- TDD: os testes do catálogo falharam primeiro (módulo inexistente) e passaram depois. Mutações manuais, cada uma desfeita em seguida: ativar sem consultar o responsável → falha `ativar_chave_sem_responsavel_ativo_falha`; jornada fixa na chave → falham `jornada_da_oferta_define_jornada_da_chave` e mais dois; seed sem checar chave existente → falha `seed_e_idempotente`; conta interna aceitando portal → falham `conta_interna_nao_tem_portal` e o teste HTTP; capacidade errada na autorização → falha `so_ceo_altera_catalogo`; resolver ignorando o estado → falha `chave_inativa_nao_resolve`.
- Testes com os nomes do mestre: `ativar_chave_sem_responsavel_ativo_falha`, `ativar_chave_com_fila_ok`, `chave_inativa_nao_resolve`, `conta_interna_nao_tem_portal`, `jornada_da_oferta_define_jornada_da_chave`; e `seed_e_idempotente` (memória e PostgreSQL), `so_ceo_altera_catalogo` (casos de uso e HTTP). Mais: contrato do repositório (memória e Prisma), seed concorrente sem duplicar, CHECKs do banco, composição padrão sem ativar nenhuma chave, HTTP (403 para os outros perfis, 409 `FILA_SEM_RESPONSAVEL`, 400 para corpo com `jornada`/`valor`/`estado`, valor da chave fora do log), CLI do seed.
- `pnpm turbo run lint typecheck test build`: **20/20 tarefas**; api 185 testes em 17 arquivos (eram 143), teste de arquitetura verde com o módulo novo.
- Docker: `docker compose restart api` → log `Catálogo semeado: 20 itens criados.`; segundo restart → `0 itens criados.`; no `crm_dev`, 6 contas, 7 ofertas com a aquisição certa e 7 chaves INATIVAS, sem fila, no formato `cf_…`; 20 registros de auditoria como `sistema`. `GET /api/crm/v1/catalogo/contas` sem token → 401.

### Não validado

- Rotas do catálogo com um token real do Clerk contra o container (só pelos testes HTTP com identidade de teste; a tela do catálogo é da Tarefa I).
- Ativar chave com fila de verdade: depende do adaptador real do `VerificadorDeFila` (Tarefa C).
- Uso de `resolverChave` pela captação (Tarefa F), inclusive a resposta pública para chave inválida ou inativa e o limite contra tentativa de adivinhar chaves.

## 2026-12-03 — Fase 1, Tarefa A: Docker de desenvolvimento e adaptador de fila

Branch `fase-1-captura-fila`. Plano: `plans/plan-003-fase-1-captura-fila.md`, Tarefa A.

### Implementado

- **Compose:** serviços `api`, `worker` e `crm` ao lado do `db` (que não foi recriado; volume `crm_pg` intacto). Imagem de desenvolvimento `docker/dev/Dockerfile` (`node:24-alpine` + pnpm 10.33.2 pelo Corepack); código montado do disco; `node_modules` em volumes nomeados por serviço (um por pasta `node_modules` usada); store do pnpm no volume `pnpm_store`. Início em `docker/dev/iniciar.sh`: `pnpm install --frozen-lockfile --filter <pacote>...`; na API, `prisma generate` + `migrate deploy` antes do `tsx watch`; worker com `tsx watch` (script novo `worker:dev`); CRM com `vite --host 0.0.0.0`.
- **Portas:** API `127.0.0.1:3333`, CRM `127.0.0.1:5280`, banco `127.0.0.1:55432`. Dentro do container a API escuta em `0.0.0.0` (`CRM_API_HOST` no `environment:`); o código não tinha guarda contra `0.0.0.0`, então nada foi relaxado.
- **Ambiente:** `env_file: .env` na API e no worker; `DATABASE_URL` do container montada por interpolação (`postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@db:5432/crm_dev`), sem valor no `compose.yaml`. O `crm` não recebe `env_file`.
- **Healthchecks:** API em `GET /api/crm/v1/saude`; worker por arquivo de batimento (`CRM_WORKER_ARQUIVO_VIVO`, tocado a cada rodada do outbox que termina sem lançar: opção nova `aoBater` do laço); CRM pela página do Vite. O worker só sobe com a API saudável (migrations aplicadas).
- **Rede `mosaico-local`:** criada por este Compose (`name: mosaico-local`, não externa); a API entra com o apelido `crm-api`.
- **Rota `GET /api/crm/v1/saude`:** pública, antes da limitação por IP e da autenticação, `Cache-Control: no-store`, corpo só `{"status":"ok"}`. A rota antiga `/api/saude` continua.
- **Fila:** porta `FilaDeTarefas` do kernel ganhou `agendarPeriodica(nome, cron, dados?)` e `publicar` passou a tipar os dados como `Record<string, unknown>` (não havia consumidores). Adaptador `FilaDeTarefasPgBoss` (`apps/api/src/infra/fila/`): schema `infra_fila`, fuso `America/Sao_Paulo`, filas com a política `exclusive` do pg-boss (a `chaveUnica` vira garantia; tarefa sem chave recebe chave aleatória; a periódica não roda sobreposta), `trabalhar`, `cancelarPeriodica`, `apagarFila`; o log de falha do pg-boss leva só nome e código do erro. O worker inicia o pg-boss (sem tarefas registradas ainda) e o para no encerramento.
- **Scripts na raiz:** `pnpm dev:up` (`docker compose up -d --build --wait`), `pnpm dev:down`, `pnpm dev:logs`. `pnpm db:down` agora para só o banco (`docker compose stop db`), em vez de derrubar o projeto inteiro.
- **Docs:** `docs/11-ambiente-e-deploy.md` (Docker de desenvolvimento, fila, variáveis, passo a passo) e `AGENTS.md` (comandos, estado, estrutura).

### Dependências novas

- **`pg-boss` 12.38.2** (api): adaptador da porta `FilaDeTarefas` (verificador periódico de prazos da Tarefa F), previsto no ADR §1 e na tabela do plan-003. Usa o PostgreSQL que já existe, num schema próprio; nada de Redis.
- **`@opentelemetry/api` 1.10.0** (transitiva): dependência par do pg-boss, instalada automaticamente pelo pnpm (`auto-install-peers`). Só a API de rastreamento, sem SDK nem envio. Efeito colateral no lockfile: o `vitest` passou a resolver o mesmo par opcional (só a chave de resolução mudou).
- Transitivas do pg-boss: `cron-parser`, `luxon`, `rrule-temporal`, `serialize-error`, `type-fest` e afins.

### Validado

- TDD: `saude_responde_sem_autenticacao_e_sem_dados` falhou com 401 antes da rota; os testes da fila falharam por falta do módulo; o do batimento do laço falhou antes da opção `aoBater`. Depois, todos passaram. Mutação manual: com a política `standard` no lugar da `exclusive`, `fila_pgboss_chave_unica_nao_duplica_tarefa_pendente` falha.
- Testes de integração da fila (PostgreSQL de teste, `crm_teste`): `fila_pgboss_agenda_e_executa_tarefa_periodica`, `fila_pgboss_executa_tarefa_unica_com_dados`, `fila_pgboss_chave_unica_nao_duplica_tarefa_pendente`, `fila_pgboss_nao_executa_duas_vezes_com_dois_workers` (dois pg-boss no mesmo schema: a periódica agendada pelos dois executa uma vez em várias passadas do cron de 1 s; 20 tarefas únicas executam uma vez cada). Esse teste falhou uma vez de forma intermitente ao cruzar a virada do minuto (a segunda execução era a ocorrência legítima do minuto seguinte, não duplicidade); agora ele espera o começo do minuto quando faltam menos de 20 s, e passou em 6 rodadas seguidas, uma delas iniciada no segundo 49.
- `pnpm turbo run lint typecheck test build`: **20/20 tarefas**; api 143 testes em 13 arquivos (eram 137), ui 22, crm 16, kernel 7, contracts 2. Teste de arquitetura verde.
- `pnpm audit --audit-level high`: exit 0 (segue o alerta moderado conhecido).
- Manual no Docker: `pnpm dev:up` terminou com os quatro serviços `healthy` em `docker compose ps`; `curl -s http://127.0.0.1:3333/api/crm/v1/saude` → `{"status":"ok"}`; CRM responde 200 em `127.0.0.1:5280`; `lsof` mostra 3333 e 5280 só em `127.0.0.1`; a API aparece na rede `mosaico-local` com o apelido `crm-api`; o schema `infra_fila` foi criado no `crm_dev` pelo worker. Recarga: editar `apps/api/src/server.ts` reiniciou o processo (`[tsx] change in ./src/server.ts Restarting...`) sem reiniciar o container (`StartedAt` igual, `RestartCount` 0); o mesmo no worker; o Vite registrou `hmr update` ao editar uma página do CRM. As edições de teste foram desfeitas.

### Não validado

- Login e telas do CRM no navegador contra os containers (a tarefa não tem tela; BrowserOS neo fica para as tarefas com UI).
- A rede `mosaico-local` com o Site-Mosaico de fato conectado (o override `compose.crm.yaml` é do plan-007).
- Subida do zero em máquina limpa (volumes de `node_modules` vazios num clone novo); aqui a primeira subida levou cerca de 30 s com a rede da máquina.
- Senha do PostgreSQL com caracteres especiais na `DATABASE_URL` interpolada (documentado que precisa de codificação para URL; não testado).
- Comportamento do pg-boss com o banco caindo e voltando (o batimento do worker para quando o outbox lança; a reconexão do pg-boss não foi exercitada).

## 2026-12-03 — Plano da Fase 1 escrito (plan-003)

- **Feito:** `plans/plan-003-fase-1-captura-fila.md` (T1.1 a T1.9, 12 tarefas A a L), status "planejado, aguardando aprovação". Nada implementado.
- **DEFINIDO pelo usuário:** T1.10 num plano do Site-Mosaico (`../Site-Mosaico/plans/plan-007-site-enviando-ao-crm.md`, escrito por subagente Opus); desenvolvimento 100% local em Docker (api, worker e crm no Compose `crm-operacao-mosaico`, código montado); horários e prazo configuráveis sem padrão; anti-robô por porta + adaptador de teste; duplicidade por telefone ou e-mail; avisos por WebSocket já na Fase 1; gestor de parceiro com vínculo de contas no cadastro.
- **Alinhado ao plan-007:** chave e idempotência no corpo (D10), rede Docker `mosaico-local` com a API em `crm-api`, `contato` de empresas com detecção de e-mail ou telefone, IP do limite pelo `X-Forwarded-For` só de proxy confiável.
- **DEFINIDO pelo usuário (03/12/2026):** D12 uma chave por serviço no `/para-empresas` (5 + "Ainda não sei"); D13 aceite com versão `PENDENTE` nos dois formulários, recusada em produção. **plan-003 e plan-007 aprovados**; execução com Sonnet alto, plan-003 primeiro e plan-007 depois das Tarefas B e F.

## 2026-12-03 — Repositório remoto ligado

- **DEFINIDO pelo usuário:** repositório privado `mosaicolabs/CRM-EcossistemaMosaico` criado por ele. Conferido como privado (sem login responde 404) e vazio antes do envio.
- **Feito:** remoto `origin` configurado; `main` (`44cb991`) e `fase-0-fundacao` enviados. Nenhum `.env` ou captura no histórico (só o `.env.example`, com nomes).
- **DEFINIDO pelo usuário:** CI automático desligado por ora (só `workflow_dispatch`); volta quando o projeto estiver mais estruturado. As variáveis `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL` já foram criadas no GitHub pelo usuário.
- **Pendente:** primeira execução do CI (manual ou ao religar); merge da Fase 0 na `main`.

## 2026-12-03 — Correções da revisão final da Fase 0

**Origem:** revisão final do branch `fase-0-fundacao` (`.superpowers/sdd/plan-002-fase-0-fundacao/final-review.md`: 0 críticos, 1 importante, 8 menores). O usuário escolheu corrigir M1, M3, M7 e M8 antes do merge na `main` local; os outros menores ficam adiados em `docs/pendencias.md` §9. O I1 foi resolvido por decisão do usuário: as capturas de `evidence/fase-0/` (com nome e e-mail) foram apagadas do git e do disco; nenhuma ref do repositório local contém `evidence/` (conferido com `git log --all -- evidence`).

### Implementado

- **M1 — Fronteira dos casos de uso:** regra nova `casos-de-uso-so-dominio-e-kernel` no `apps/api/.dependency-cruiser.cjs`. Um caso de uso só importa o próprio módulo (`dominio/` e `casos-de-uso/`), o kernel e `@mosaico-crm/contracts`; `infra/`, `http/`, `@mosaico-crm/database` (Prisma), `express`, `@clerk/*`, outros pacotes e built-ins do Node são recusados. O domínio já estava coberto por `dominio-isolado`; ganhou uma fixture que prova a recusa de `infra/` e `express`.
- **M3 — Clerk inacessível:** no `IdentidadeClerk`, falha de rede ou de JWKS ao verificar o token (`reason` `jwk-remote-failed-to-load`, `jwk-failed-to-resolve`, `secret-key-invalid`, `fetch failed`, timeout, códigos de rede em `cause`) vira `INDISPONIVEL` (503). Token inválido ou expirado continua `SEM_SESSAO` (401); na dúvida, continua 401. A falha do banco ao consultar o vínculo também vira 503, com mensagem que não culpa o provedor.
- **M8 — Outbox em `FALHOU`:** o `ExecutorOutbox` recebe um log opcional e, ao virar `FALHOU` (tentativas esgotadas, sem manipulador ou trava expirada vezes demais), registra em nível `error` só `tipo`, `id` e `tentativas`, sem os dados do evento nem o `ultimoErro`. O worker passa o logger pino.
- **M7 — Registro:** a linha "Estado" do `AGENTS.md` diz que a Fase 0 está concluída e revisada.
- **Evidências:** os documentos que citavam `evidence/fase-0/` (`progress.md`, `plans/plan-002-fase-0-fundacao.md`) agora dizem que a validação no BrowserOS neo foi feita em 03/12/2026 e está registrada em texto neste arquivo; as capturas não são versionadas. Saiu de `docs/pendencias.md` o item de borrar capturas antes do push. `evidence/` entrou no `.gitignore` da raiz.

### Validado

- TDD: os testes novos falharam antes da correção e passaram depois (M1: 2 falhas; M3: 6 falhas; M8: 3 falhas). Saídas no `final-fix-report.md` da pasta da revisão.
- `pnpm turbo run lint typecheck test build --force`: **20/20 tarefas**, **184 testes em 23 arquivos** (api 137, ui 22, crm 16, kernel 7, contracts 2), com o PostgreSQL local de pé.
- `pnpm audit --audit-level high`: exit 0; segue 1 alerta moderado (`@stablelib/ed25519`).
- O teste `codigo_real_sem_violacoes` continua verde com a regra nova: o código de `src/` já respeitava a fronteira.

### Não validado

- **CSP do build** num navegador (M6): a validação foi no `vite dev`, que não recebe a CSP.
- **Console do navegador** na validação do BrowserOS neo (a ferramenta não deu acesso ao log).
- **Desativação pela interface com duas sessões abertas** ao mesmo tempo.
- **CI no GitHub:** não há remoto; o workflow nunca rodou.
- O 503 do M3 foi testado com erros simulados no formato do `@clerk/backend`, não com o Clerk de fato fora do ar; a casca do CRM não ganhou mensagem própria para 503 nesta correção.

## 2026-12-03 — Fase 0 implementada no branch `fase-0-fundacao` (aguardando revisão final)

**Origem:** `plans/plan-002-fase-0-fundacao.md`, aprovado pelo usuário em 02/12/2026 ("Aprovo, execute"), com D1 (git local, sem remoto) e D2 (instância de desenvolvimento do Clerk) autorizados. Execução por subagentes, uma revisão por tarefa (Tarefas A a I). Commits de `44cb991` (docs) a este fechamento, no branch `fase-0-fundacao`. Nada foi enviado a remoto nem publicado.

### Implementado

- **A — Monorepo:** pnpm 10.33.2 + Turborepo 2.11.12, Node 24, TypeScript 6.0.3 estrito, ESLint, Vitest; `packages/config`; Compose `crm-operacao-mosaico` com PostgreSQL 17 em `127.0.0.1:55432` e os bancos `crm_dev` e `crm_teste`.
- **B — Teste de arquitetura** com dependency-cruiser: domínio isolado, casos de uso sem adaptadores, módulo só pela API pública, código de produção sem dublês de teste.
- **C — Kernel** (`packages/kernel`): ids, relógio, `Resultado`, erros com os códigos `VALIDACAO`, `SEM_SESSAO`, `SEM_PERMISSAO`, `NAO_ENCONTRADO`, `CONFLITO`, `LIMITE`, `INDISPONIVEL`, `INTERNO`, eventos e portas.
- **D — Infraestrutura:** Prisma 7 com vários schemas (`acesso`, `auditoria`, `infra`), unidade de trabalho, outbox transacional com executor (posse da trava, tentativas, reclaim) e guarda que recusa banco de teste sem o sufixo `_teste`.
- **E — Módulo `acesso`:** perfis, capacidades, convite, primeiro CEO, desativação, troca de perfil, auditoria; o último CEO não pode ser removido; `GESTOR_PARCEIRO` *fail-closed* sem `contaId`.
- **F — API Express:** helmet, CORS fechado, limite de requisições, corpo limitado, envelope de erro com `requestId`, logs pino sem dado pessoal, autenticação Clerk com o perfil lido do banco a cada requisição, rotas do acesso, worker e CLI `criar-primeiro-ceo`.
- **G — Design system** (`packages/ui`): tokens Mosaico, Work Sans auto-hospedada, Phosphor duotone, componentes no padrão shadcn; testes de cores proibidas, contraste e hash da fonte.
- **H — Casca do CRM** (`apps/crm`): login Clerk em pt-BR, `/eu` com nome e perfil, telas de sem acesso e de configuração ausente, CSP no build.
- **I — Fechamento:** `.github/workflows/ci.yml` (só arquivo), comandos reais no `AGENTS.md`, versões em `docs/02-stack.md`, ambiente em `docs/11-ambiente-e-deploy.md`, pendências e dívida técnica em `docs/pendencias.md`. A validação no BrowserOS neo está registrada em texto abaixo; as capturas não são versionadas (contêm dados pessoais).

### Validado

- `pnpm turbo run lint typecheck test build --force` em 03/12/2026: **20/20 tarefas**, **167 testes em 23 arquivos** (api 120, ui 22, crm 16, kernel 7, contracts 2; database sem testes próprios), com o PostgreSQL local de pé.
- Os cinco casos do Foco de revisão têm teste: `desativado_perde_acesso_na_proxima_requisicao`, `papel_do_cliente_ignorado`, `json_malformado_400_sem_stack` e `corpo_acima_do_limite_413`, `cors_origem_desconhecida_sem_allow_origin` e `nao_remove_ultimo_ceo`.
- **BrowserOS neo (03/12/2026)**, resultados registrados em texto aqui (as capturas não são versionadas, porque contêm nome e e-mail):
  - o CEO entra e vê nome e perfil;
  - um ATENDENTE convidado entra;
  - o ATENDENTE recebe 403 ao tentar desativar um usuário;
  - o CEO desativa o atendente (caso de uso no servidor, com auditoria), a sessão do Clerk é revogada e o novo login mostra "Sem acesso";
  - foco visível (anel laranja);
  - 768 px sem rolagem horizontal.
- Revisão do `guardiao-da-marca` na G (conforme) e na H (ajustes sem achado alto; a localização pt-BR foi corrigida).
- Sintaxe do `ci.yml` conferida com um parser YAML.
- `pnpm audit --audit-level high` passa (exit 0) depois do override do `effect`; resta 1 alerta moderado (`@stablelib/ed25519`, sem correção).
- Repasse de `DATABASE_URL_TESTE` pelo turbo: com `passThroughEnv`, um valor de sonda vindo só do ambiente chega aos testes (a guarda `_teste` o recusa, como esperado); sem `passThroughEnv`, o turbo descarta o valor do ambiente e os testes usam o `.env`. Ou seja, sem a correção o CI falharia.

### Não validado

- **CI no GitHub real:** não há remoto; o workflow nunca rodou. `actionlint` não está instalado, então o arquivo não passou por ele.
- Clerk de produção (não existe); só a instância de desenvolvimento foi usada.
- Console do navegador na validação (a ferramenta não deu acesso ao log; os logs da API e do Vite ficaram sem erro).
- Desativação pela interface com duas sessões abertas ao mesmo tempo; 1280 px só na tela do atendente.
- Imagem Docker de produção da API e do worker (a Fase 0 roda com `tsx`).

### Desvios do plano mestre (registrados)

- **D4:** o worker é o segundo ponto de entrada de `apps/api` (`src/worker.ts`), não um `apps/worker` separado. Os dois compartilham os módulos sem duplicação; o container separado continua planejado para o deploy.
- **D5:** só o módulo `acesso` nasce na Fase 0; os outros módulos nascem na fase que precisar deles.
- **Runtime `tsx` na Fase 0:** o kernel e os pacotes exportam `src/*.ts` sem build, então a API e o worker rodam com `tsx` (por isso `tsx` está em `dependencies`). O empacotamento de produção fica para o deploy da homologação.
- **Componentes shadcn escritos à mão** (cva + radix-ui), sem rodar a CLI (que baixa do registry remoto) e sem `components.json`.
- **`GESTOR_PARCEIRO` fail-closed sem `contaId`**, inclusive em `painel.ver`. Nota para a Fase 1: definir como o painel do gestor de parceiro passa a conta.
- **`turbo.json`:** a tarefa `build` declara `VITE_CLERK_PUBLISHABLE_KEY` e `VITE_API_URL` em `env` e o `.env` da raiz em `inputs`, para que o cache do build mude quando elas mudam.
- **Nomes de env da API:** os do código (`CRM_API_PORTA`, `CRM_API_HOST`, `CRM_TRUST_PROXY`, `CRM_LIMITE_REQUISICOES`, `CRM_JANELA_LIMITE_MS`, `CRM_ORIGENS_PERMITIDAS`, `LOG_LEVEL`); `PORT` saiu do plano. Sem `NODE_ENV`, vale `production`.
- **`turbo.json`, tarefa `test`:** `passThroughEnv: ["DATABASE_URL_TESTE"]`, porque o turbo roda em modo `strict` e filtraria a variável no CI.
- **CI:** o filtro `--filter=...[origin/main]` do brief vale só em pull request (contra a base do PR); em push na `main` o CI roda tudo, porque a comparação com `origin/main` não selecionaria nada.

### Decisões do usuário durante a execução (DEFINIDO)

- 03/12/2026: login com Google desligado na instância de desenvolvimento do Clerk. O usuário de teste convidado foi desativado no CRM e o convite revogado no Clerk; o atendente de teste ficou INATIVO como registro.

### Dependências e justificativa

Versões exatas em `docs/02-stack.md`. Uma linha por pacote ou grupo:

- `turbo`: orquestra lint, typecheck, test e build com cache e filtro do que mudou.
- `typescript`, `@types/node`: linguagem única, modo estrito; 6.0.3 por compatibilidade com o typescript-eslint.
- `eslint`, `typescript-eslint`: lint, incluindo a proibição do `lucide-react`.
- `vitest`: testes unitários, de integração e de componente.
- `dependency-cruiser`: motor do teste de arquitetura (fronteiras de módulo e camadas).
- `express`: servidor HTTP da API (DEFINIDO no ADR).
- `@clerk/express`: verificação do token do Clerk no servidor.
- `helmet`: cabeçalhos de segurança.
- `express-rate-limit`: limite de requisições por IP.
- `pino`, `pino-http`: logs JSON com `requestId` e redação de dados pessoais.
- `dotenv`: lê o `.env` da raiz em desenvolvimento (API, worker, CLI, Prisma e testes).
- `tsx`: roda TypeScript direto na API e no worker (o kernel exporta `.ts`); runtime da Fase 0.
- `zod`: validação de toda entrada e contratos compartilhados (`packages/contracts`).
- `supertest`, `@types/supertest`, `@types/express`: testes HTTP da API e tipos.
- `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `@types/pg`: ORM, migrations e driver do PostgreSQL com vários schemas.
- `react`, `react-dom`, `@types/react`, `@types/react-dom`: interface do CRM e dos componentes.
- `@clerk/react`: login no CRM, com o token só em memória pelo SDK.
- `@clerk/localizations`: tela de login em pt-BR (identidade verbal); mesmo release do `@clerk/react`.
- `@tanstack/react-query`, `axios`: busca e cache do `/eu` e tratamento de 401/403 na casca.
- `@phosphor-icons/react`: ícones duotone (Lucide proibido).
- `radix-ui`: primitivos acessíveis dos componentes (Dialog do painel lateral).
- `class-variance-authority`, `clsx`, `tailwind-merge`: variantes e junção de classes no padrão shadcn.
- `vite`, `@vitejs/plugin-react`: dev server e build do CRM.
- `tailwindcss`, `@tailwindcss/vite`: estilos com os tokens Mosaico.
- `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `jsdom`: testes de componente (o `dom` é peer exigido pelo RTL 16).
- `pnpm.overrides` `effect` 3.22.1 (transitiva do `prisma`): corrige o alerta alto GHSA-7589-6fvf-x4pw; 3.22.1 é a primeira versão corrigida e foi publicada em 30/07/2026 (mais de 14 dias). Sai quando o Prisma trouxer a versão corrigida.

## 2026-12-02 — Plano da Fase 0 escrito (aguardando aprovação)

- `plans/plan-002-fase-0-fundacao.md`: tarefas A a I, que cobrem as T0.2 a T0.5 do plano mestre. Inclui arquivos, interfaces, nomes de teste, versões exatas e o Foco de revisão da fase.
- **Versões:** conferidas no registro npm em 02/12/2026, todas publicadas há pelo menos 14 dias. Ficou o TypeScript 6.0.3, porque o typescript-eslint 8.73.0 não aceita o 7.x.
- **Prisma 7:** o suporte a `schemas`/`@@schema` (um schema por módulo) e ao adapter `PrismaPg` foi conferido pelo Context7.
- **Contraste:** texto branco sobre `#F25017` mede 3,54:1 (reprova AA em texto normal). O `#141414` mede 5,21:1 e foi proposto como provisório (D3), até o designer decidir.
- **Desvios do plano mestre propostos no plan-002, ainda não aprovados:**
  - só o módulo `acesso` nasce agora (D5);
  - o worker é o segundo ponto de entrada de `apps/api` (D4).

  Os nomes de teste do plano mestre foram mantidos.
- **Não feito:**
  - nenhum código, dependência, `git init`, banco local ou recurso externo;
  - a instância de desenvolvimento do Clerk (D2) e os commits locais (D1) dependem de autorização.

## 2026-12-02 — Produto criado: spec, plano mestre, ADR de stack e estrutura SDD

**Origem:** brainstorm com o usuário em 02/12/2026, em 7 rodadas de perguntas e mais 1 rodada da revisão independente. Seguiu-se o plano mestre e, depois, 3 rodadas sobre a stack. A pasta foi criada com `/novo-produto CRM Operacao Mosaico`.

### Criado (documentação; nenhum código)

- `docs/spec.md`: PRD do produto. **Aprovado pelo usuário** em 02/12/2026 ("Aprovo, siga").
- `plans/plan-001-plano-mestre.md`, com:
  - 8 fases e 38 tarefas;
  - a linguagem do domínio;
  - testes de aceitação;
  - o Foco de revisão (5 casos de risco).

  O usuário escolheu a execução **por subagentes**.
- `docs/adr-001-stack.md`: stack informada pelo usuário mais as lacunas fechadas. **Aprovado pelo usuário** em 02/12/2026 ("Aprovo o ADR").
- `docs/briefing.md`, `AGENTS.md`, `CLAUDE.md`, a estrutura SDD (scaffold da skill `sdd-projeto`), as guidelines em `docs/` e os agentes em `agents/` e `.claude/agents/`.
- Os arquivos antigos em `../docs/superpowers/specs|plans/` ficaram como ponteiros para os daqui.

### Decisões do usuário registradas (DEFINIDO)

- **Relação com os outros sistemas:**
  - CRM novo e separado; o Sistema Comercial Mosaico é a ferramenta de venda dos afiliados captados;
  - o site não tem banco e envia ao CRM. Registrado também em `../Site-Mosaico/docs/backend-planejado.md`, `../Site-Mosaico/AGENTS.md` e `../docs/ECOSSISTEMA.md`.
- **Banco e arquitetura:** PostgreSQL único, com jornadas em entidades distintas; Arquitetura Limpa num monólito modular.
- **Visual:** Work Sans (no lugar de Plus Jakarta Sans) e Phosphor duotone.
- **Stack:**
  - React/Vite/Tailwind/shadcn;
  - Node/Express/Prisma/TS;
  - Neon;
  - Clerk com 2FA obrigatório para usuários internos;
  - Resend, Cloudflare, Sentry, Vitest + BrowserOS neo;
  - GitHub Actions + Turborepo, com repositório privado na mosaicolabs.
- **Infraestrutura:**
  - VPS Hostinger com Docker, exposta só por Cloudflare Tunnel;
  - landings em HTML estático no R2, servidas por Worker;
  - WebSocket no inbox;
  - fila no PostgreSQL, preparada para migrar para o Upstash;
  - IA do bot decidida na Fase 4;
  - dois apps de frontend (crm./portal.);
  - Postgres local no dev e Neon separado em homologação e produção.

### Validado

- Links e agentes conferidos com `check_links.py` e `check_agents.py` da skill `sdd-projeto` (ver o relatório da sessão).

### Não validado / pendente

- **Nenhum código, dependência, repositório, banco ou recurso externo foi criado.**
- A Tarefa 0.2 (código) começa pelo `plans/plan-002-fase-0-fundacao.md`, depois que ele for aprovado.
- Pendências de negócio e jurídicas em `docs/pendencias.md`: LGPD, comissões, contrato com o Sistema Comercial, API do ECOA, horários e prazos, contas externas.
