# Relatório da Fase 1 — Captura + fila, e a nova interface (plano 004)

Escrito em 06/12/2026 (plano 004, Tarefa I, parte 2). Status: **rascunho para leitura do responsável**. Nada foi publicado, nenhum deploy foi feito e nenhum dado real de pessoa foi usado.

Etiquetas (ver `../../../docs/GOVERNANCA.md`): **OFICIAL**, **DEFINIDO** (decisão expressa do usuário), **RECOMENDADO** (proposta do agente), **PENDENTE** (depende de confirmação), **EXEMPLO FICTÍCIO**. Estados de implementação: **implementado**, **validado**, **planejado**.

Fontes:
- `progress.md` (entradas de 03/12 a 06/12/2026);
- `plans/plan-003-fase-1-captura-fila.md` e `plans/plan-004-refatoracao-ui-shadcn.md`;
- `docs/pendencias.md` (§10 a §12);
- ledger `.superpowers/sdd/plan-004-refatoracao-ui-shadcn/progress.md` (validação no BrowserOS neo) e `task-I1-report.md`;
- `git log --oneline fase-1-captura-fila` (29 commits sobre a `main`) e `git log --oneline main..HEAD` no branch `ui-shadcn` (46 commits sobre `fase-1-captura-fila`).

---

## 1. Resumo em cinco linhas

1. A Fase 1 está **implementada** no branch `fase-1-captura-fila`: um envio de teste pela porta pública cai na fila certa, com dono, prazo, origem e próxima ação.
2. O branch está no remoto (`origin/fase-1-captura-fila`, último commit `c1fcd81`) e segue no PR **mosaicolabs/CRM-EcossistemaMosaico#2** para a `main`. A `main` ainda não tem a Fase 1.
3. O plano 004 trocou a pele do CRM (Geist, Lucide, shadcn/ui), padronizou avisos e mensagens de erro e criou **Contatos** e **Empresas**, no branch `ui-shadcn` (sem push).
4. Validado: testes automáticos verdes e o roteiro da Fase 1 no BrowserOS neo em 1280 e 1440 px (04/12); as telas novas foram vistas no BrowserOS neo só em ~1280 px (06/12).
5. Não validado: avisos em tempo real num navegador real, perfis sem login de teste, 390 px, teclado real nas telas novas e a revisão final do branch `ui-shadcn`.

---

## 2. O que a Fase 1 entregou (captura + fila)

Estado: **implementado**, com a revisão final do branch (Opus) e a rodada única de correções feitas em 06/12/2026. PR **mosaicolabs/CRM-EcossistemaMosaico#2** (branch `fase-1-captura-fila` → `main`). A situação atual do PR (aberto, em revisão ou com merge) não foi conferida nesta tarefa: o `gh` não está instalado nesta máquina, e a `main` local não contém os commits da Fase 1.

| Tarefa | O que existe | Commit principal |
| --- | --- | --- |
| A. Ambiente | `db`, `api`, `worker` e `crm` no Compose `crm-operacao-mosaico`, só em `127.0.0.1`, com recarga automática; fila pg-boss (verificador de prazos a cada minuto) | `e77b7fc` |
| B. Catálogo | Conta, oferta, campanha, nicho, landing (sem publicar) e chave de formulário com ativação; seed com 6 chaves de EMPRESA e 1 de AFILIADO, inativas | `fe6ef6d` |
| C. Filas | Filas, carteiras, disponibilidade, horário de trabalho e de atendimento, prazo de primeiro contato **sem valor de fábrica** (DEFINIDO, D4) | `45457a2` |
| D. Funis | Funil padrão (etapas EXEMPLO FICTÍCIO), funis por conta ou campanha, `categoriaBase` obrigatória, perder exige motivo | `b36ecc7` |
| E. Distribuição | Rodízio dentro da carteira, fila reserva do CEO, tarefa inicial, prazos em horário útil (`America/Sao_Paulo`), alerta de prazo estourado | `d90866f` |
| F. Porta pública | `POST /api/publico/v1/leads`: chave, idempotência, dedupe por telefone ou e-mail (DEFINIDO, D6), atribuição, anti-robô de teste, aceite `PENDENTE` só fora de produção, limite por IP e por chave | `afa512b` |
| G. Trabalho no lead | Mover etapa, notas, concluir tarefa exigindo a próxima, linha do tempo, "minhas tarefas de hoje", visibilidade por fila e carteira | `695f2c9` |
| H. Avisos | Avisos internos do outbox e WebSocket `/api/crm/v1/tempo-real` (token na primeira mensagem, nunca na URL) | `895a04e` |
| I, J. Telas | Configuração (catálogo, filas, funis, usuários) e operação (fila, reserva, ficha, tarefas, sino) | `b31850a`, `aeea152` |
| K. Painel | Funil por jornada e equipe, visões SQL no schema `painel`, cada KPI com definição e fonte | `b342e09` |
| L. Fechamento | Docs, revisão final e correções I1 a I4, m1, m2 e m8 | `583ae50` … `c1fcd81` |

Fora da Fase 1 (DEFINIDO): a T1.10 (Site Mosaico enviando ao CRM) tem plano próprio no `Site-Mosaico`; homologação, VPS, Turnstile real e produção são planos separados, cada um com autorização.

---

## 3. O que a nova interface entregou (plano 004, branch `ui-shadcn`)

Estado: **implementado** nas Tarefas A a H e na parte 1 da Tarefa I. Falta a parte final da Tarefa I (revisão final do branch, auditoria de dependências, docs e PR com autorização).

| Entrega | O que mudou | Commits |
| --- | --- | --- |
| Geist e Lucide | Fonte Geist e Geist Mono auto-hospedadas e ícones Lucide, **só no CRM** (DEFINIDO pelo usuário em 06/12/2026). Work Sans e Phosphor saíram do bundle do CRM; o `check:bundle` confere isso a cada `pnpm verificar` | `433ebe3`, `59bdf7f` |
| Primitivos shadcn | 22 componentes Radix em `packages/ui` (Button, Sheet, Alert, AlertDialog, Toaster, Tabs, Sidebar, Table…), presos aos tokens Mosaico: laranja `#F25017` como ação principal, texto escuro sobre laranja, sem gradiente | `7538c8f`, `a60472e` |
| Alertas e toasts | Toast para resultado de ação (um por ação, clique duplo ignorado); alerta junto do formulário com foco no primeiro erro; alerta com "Tentar de novo" quando a página não carrega; caixa de confirmação no lugar do `window.confirm` | `5c645a2`, `85d1031` |
| Mensagens amistosas | A API manda um `motivo` estável em todo conflito; o CRM traduz por um catálogo. O texto do servidor nunca aparece na tela. O código para o suporte só aparece em falha do servidor | `0ac462f`, `9210e4f`, `43ebbf0` |
| Sidebar | Menu lateral recolhível (só ícones, com dica), em painel no celular, grupos Visão geral, Operação, Relacionamento e Configuração, cabeçalho com sino e menu do perfil, link "Pular para o conteúdo" | `23e755c`, `202cdf3` |
| Tabelas | `TabelaDados` (filtros na URL, ações da linha num menu, estado vazio com ação), criar e editar em painel lateral nas telas de configuração | `e220408` … `322fac1` |
| Quadro e ficha | Fila de leads com alternância Lista/Quadro (colunas por etapa, "Mover para…", sem arrastar); ficha do lead no layout do Atomic CRM | `dd28b34`, `46383ed`, `5fe60e5` |
| Contatos | `/contatos`: pessoas captadas, em abas por jornada, sem fundir jornadas; busca por nome, e-mail ou telefone **no corpo de um POST**, nunca na URL nem no log | `7251844` … `64c61ae` |
| Empresas | `/empresas` e `/empresas/:id`: contas do portfólio em cartões, abas por jornada, frente da Renda Mosaico (`codigoFrente`) ligada à conta | `66c97a8` … `2331be6` |
| Pele final | Painel, início, entrar, sem acesso, sem permissão, 404 e configuração ausente; auditoria de Web Interface Guidelines (27 itens corrigidos, 10 abertos) | `b02bfca` … `7e1135d` |

Dependências novas do plano 004 (justificadas no `progress.md`): `lucide-react` 1.88.0, `@fontsource-variable/geist` e `geist-mono` 5.3.1, `sonner` 2.0.8 e `tw-animate-css` 1.4.0.

---

## 4. Telas, descritas em texto

Não há capturas no git (regra do projeto: capturas ficam fora e são apagadas). As descrições abaixo vêm do que foi visto no BrowserOS neo com o CEO logado e dados EXEMPLO FICTÍCIO, e do código.

- **Casca.** À esquerda, a sidebar com o símbolo oficial (`mosaico-icon_bg.svg`) e o texto "CRM Operação". Grupos: Visão geral (Início, Painel), Operação (Fila de leads, Minhas tarefas, Fila reserva), Relacionamento (Contatos, Empresas) e Configuração. Recolhida (Ctrl/Cmd+B), mostra só os ícones. No topo da página: botão de recolher, trilha de navegação, sino de avisos e menu do perfil (nome, perfil, disponibilidade, Sair).
- **Fila de leads, modo Lista.** Tabela com filtros facetados (conta, campanha, nicho, etapa, responsável, prazo estourado, morno) guardados na URL, paginação embaixo e etapa com rótulo e ícone, nunca só cor.
- **Fila de leads, modo Quadro.** Uma coluna por etapa do funil escolhido, na ordem do funil, com nome, categoria e contagem. Cada cartão traz as iniciais, o nome, a conta, a campanha, o responsável e o prazo, e o menu "Mover para…". Perdido pede o motivo numa folha lateral.
- **Ficha do lead.** Cabeçalho com iniciais, nome, jornada, etapa e responsável. Coluna principal: próxima ação, nova nota e linha do tempo. Coluna lateral: contato, dados da jornada, origem e UTM, registros relacionados ("possível mesmo contato", sem fundir).
- **Contatos.** Abas Afiliados, Empresas e Compradores de parceiros, só as que o perfil enxerga. Campo de busca (espera de 300 ms), filtros de etapa, conta, responsável e, em Afiliados, frente. Cada linha: iniciais, nome, rótulo secundário (cidade/UF, empresa ou conta), etapa, responsável e "última atividade há X". A lista não mostra telefone nem e-mail. Na validação, a busca "Pessoa" foi só no corpo do POST e a URL ficou sem ela.
- **Empresas.** Cartões tipográficos (sem logo de parceiro), com nome, tipo, frente, ofertas e leads abertos **por jornada, sem total somado**. A busca filtra pelo nome da conta.
- **Empresa (detalhe).** Abas Visão geral (ofertas, campanhas, chaves ativas), Compradores, Afiliados e, só na conta interna Mosaico, Empresas clientes. A aba Afiliados lista os **interessados** pela frente da conta ou pelo "Quero indicar" e traz o bloco **"Aprovados para esta empresa" em estado vazio**, com o texto: os aprovados chegam com a avaliação de afiliados, que é a Fase 2. Conta sem frente explica como ligar em Configuração › Contas.
- **Painel.** Cartões e tabela de funil por jornada (três jornadas rotuladas, sem total), equipe e prazos, gráfico nas cores `--chart-*` (laranja e neutros, sem gradiente), "Metas: [PENDENTE]" e dica de definição e fonte em cada KPI.
- **Configuração.** Contas, ofertas, campanhas, nichos, landings, chaves, filas, funis e usuários em `TabelaDados`, com criar e editar em painel lateral. Em Contas, o campo novo "Frente da Renda Mosaico".
- **Avisos e erros.** Toasts no canto superior direito, anunciados por `aria-live`; alertas junto do formulário; caixa de confirmação para excluir. Telas de entrar, sem acesso, sem permissão e 404 na pele nova.

---

## 5. O que foi validado

### Testes automáticos

| Momento | Resultado |
| --- | --- |
| Fechamento da Fase 1, depois da rodada de correções (06/12/2026) | `pnpm turbo run lint typecheck test build --force`: 20 de 20 tarefas. API 422, CRM 45, UI 24, contracts 12, kernel 7. `pnpm audit --audit-level high`: sem alerta alto; 1 moderado conhecido (`@stablelib/ed25519` via `@clerk/express`) |
| Plano 004, Tarefa I1 (06/12/2026) | `pnpm verificar` (lint, typecheck, test, build e `check:bundle`): 21 de 21 tarefas. CRM 117 testes (22 arquivos), UI 30, API 452 (53 arquivos, do cache do turbo, sem mudança de código). `check:bundle`: sem Phosphor nem Work Sans; Geist presente |

Os testes de aceitação do plano mestre (T1.1 a T1.9) passam com os mesmos nomes. Os testes nomeados do plano 004 (Tarefas A a H) passam, inclusive `busca_vai_no_corpo_e_nao_na_url`, `busca_nao_aparece_no_log`, `afiliados_so_para_ceo_e_gestor_afiliados`, `aprovados_mostra_estado_vazio_da_fase_2` e `nenhuma_tela_exibe_a_mensagem_do_servidor`.

### Navegador (BrowserOS neo, CEO logado, contra os containers)

- **04/12/2026, 1280 e 1440 px (interface da Fase 1):** roteiro completo. Criar chave, ativação bloqueada com mensagem legível, ativar; `curl` na porta pública → 201 com protocolo; lead na fila certa, com dono e prazo; mover etapa; Perdido pede motivo; concluir exige a próxima ação; painel com as três jornadas rotuladas; console sem erros; nenhuma URL com dado pessoal.
- **06/12/2026, nova interface:** sidebar em 1280 px (Geist, Lucide, grupos, trilha, menu do perfil, recolher por Ctrl+B); Contas em `TabelaDados`, menu da linha e painel de edição (nada salvo); e, em ~1273 px, Contatos (abas por jornada, busca fora da URL), Empresas (cartões tipográficos, contagens por jornada separadas), Painel (pele nova, gráfico laranja) e Quadro (colunas na ordem do funil, cartões com iniciais, "Mover para…").

---

## 6. O que NÃO foi validado

- **Aviso em tempo real no navegador** (critério 4.5 do plan-003): o BrowserOS neo não abre WebSocket para `127.0.0.1`. O servidor responde ao upgrade e grava o aviso; no navegador, o sino mostra "Avisos em tempo real desligados" e lista o aviso ao recarregar.
- **Perfis sem login de teste:** atendente, gestor de afiliados e gestor de parceiro só por testes. Não há logins desses perfis no Clerk de desenvolvimento. Isso inclui o 403 do atendente em `/empresas` e o seletor de conta do gestor de parceiro.
- **Nova interface em 1440 e 390 px**, sidebar no celular (painel lateral), Tab real até "Pular para o conteúdo", dicas reais da sidebar e console limpo nas telas novas.
- **Toasts e alertas forçando erro** (validação, conflito e queda de rede) no navegador: só testes jsdom.
- **Hover e toque reais da dica dos KPIs:** o overlay do agente intercepta o ponteiro.
- **Revisões pendentes do plano 004:** `guardiao-da-marca` e `revisor-seguranca` nas Tarefas G, H e I; revisão final do branch `ui-shadcn` (Opus) e a rodada de correções.
- **Token real do Clerk no WebSocket** (renovação a cada ~60 s) e o comportamento atrás do Cloudflare Tunnel.
- **Build de produção num navegador** (CSP do `vite build`, M6) e qualquer ambiente de homologação.

Achados Minor da validação de 06/12, ainda abertos: a tabela "Funil por jornada" do painel corta à esquerda em ~1273 px (rolagem horizontal); o rótulo "Empresas abertos" tem erro de concordância; a coluna Perdido do quadro fica fora da área visível sem indicar a rolagem.

---

## 7. Pendências e decisões em aberto

### Decisões do usuário

| Etiqueta | Item | Situação no código | Origem |
| --- | --- | --- | --- |
| PENDENTE | **Atendente sem acesso a `/empresas`** (ruling R4): Empresas exige a capacidade `painel.ver` (CEO e gestores); o atendente não vê o item nem a rota, e a API responde 403 | Implementado assim | Ledger do plano 004, Tarefa H (I4) |
| PENDENTE | Nome do responsável na lista de Contatos para atendentes (hoje alinhado à regra da fila: "Outra pessoa" para quem não gerencia usuários) | Corrigido para a regra da fila | `progress.md`, Tarefa G |
| PENDENTE | Funil padrão com etapas EXEMPLO FICTÍCIO também no seed de produção | Seed em todo ambiente | `pendencias.md` §10 |
| PENDENTE | Recriar o banco `crm_dev` (exige apagar o volume `crm_pg`, só com autorização) | Nada quebra hoje | `pendencias.md` §10 |
| RECOMENDADO | "Primeiro contato" = conclusão da primeira tarefa; "lead parado" = lead aberto sem próxima ação em dia | Visões do painel | `pendencias.md` §10 |
| PENDENTE | Ordem do PR do `ui-shadcn`: depois do merge do PR #2 (plano 004, D13) | — | Plano 004 |

### Ações do usuário

- Acrescentar ao `.env.example` só os nomes `CRM_LIMITE_SEGREDO`, `CRM_ORIGENS_PUBLICAS`, `CRM_PUBLICO_LIMITE_IP`, `CRM_PUBLICO_LIMITE_CHAVE` e `CRM_PUBLICO_JANELA_MS` (o arquivo é bloqueado para agentes).
- Autorizar o push do branch `ui-shadcn` e o PR dele, quando a revisão final estiver feita.
- Criar logins de teste dos outros perfis no Clerk de desenvolvimento, se quiser a validação no navegador por perfil.

### Dados de negócio (não inventar)

- Horários de atendimento, prazos de primeiro contato e metas do painel: **[PENDENTE]**.
- Critérios de avaliação de afiliados e regra da nota (pesos, bônus "morno"): **[PENDENTE]**. Bloqueia a avaliação real da Fase 2.
- Contrato de integração com o Sistema Comercial Mosaico: **[PENDENTE]**. A liberação segue manual.
- Jurídico/LGPD (base legal, aceite, retenção, compartilhamento com parceiros): **[PENDENTE]**. Bloqueia captação real e produção.

### Dívida técnica

Lista completa em `docs/pendencias.md` §9, §11 e §12. Os pontos que pesam antes da homologação: `CRM_TRUST_PROXY` aceitando `uniquelocal` em produção (m3), vaga de WebSocket liberada antes do fecho real (m9), pedaço principal do Vite (649 kB no `index` depois da divisão da Tarefa E; acompanhar), limites da porta pública para CGNAT (m4) e o oráculo parcial de contato existente (m5).

---

## 8. Ligação com a Fase 2

A Fase 2 (afiliados ponta a ponta) parte das telas do plano 004, sem tela nova de "lista de afiliados": cada peça já tem um lugar. Plano: `plans/plan-005-fase-2-afiliados.md` (rascunho para aprovação).

| Tela entregue | Como vira base da Fase 2 |
| --- | --- |
| **Ficha do lead** (`/leads/:id`) | A coluna principal de um lead `AFILIADO` ganha o bloco **Avaliação**: checklist de critérios, nota decomposta, entrevista registrada, decisão (aprovar, recusar com motivo, pedir complemento) e, depois da aprovação, a confirmação manual da liberação no Sistema Comercial. A coluna lateral já mostra os dados do formulário, a frente e o sinal "morno" (`interesse`) |
| **Contatos › Afiliados** | Ganha o filtro "Situação da avaliação" (em avaliação, complemento pedido, aguardando liberação, liberado, recusado), na URL e sem dado pessoal. Serve de lista de trabalho do gestor de afiliados |
| **Empresas › aba Afiliados** | O bloco **"Aprovados para esta empresa"**, hoje em estado vazio, passa a listar os afiliados aprovados e direcionados àquela conta de parceiro (aguardando liberação e liberados). A frente (`codigoFrente`) ligada à conta na Tarefa H é o elo entre o formulário da Renda Mosaico e a empresa |
| **Painel** | Ganha a seção **Afiliados**: cadastros, em avaliação, aprovados e recusados, tempo de avaliação e mornos vs. frios, por período, cada KPI com definição e fonte, sem somar com outras jornadas |
| **Configuração** | Ganha "Critérios de avaliação" e "Regra da nota" no mesmo padrão de tabela e painel lateral, editáveis pelo gestor de afiliados e pelo CEO |
| **Alertas, toasts e mensagens** | Os novos conflitos da Fase 2 (decisão já tomada, aprovar sem frente, liberar sem aprovação) entram com `motivo` estável e texto no catálogo do CRM |

Regras que a Fase 2 mantém: CPF só na formalização e criptografado (a Fase 2 não coleta CPF, salvo decisão em contrário); jornadas separadas; nada de disparo em massa; liberação no Sistema Comercial manual.

### Decisão que o usuário precisa confirmar agora

**Atendente sem acesso a `/empresas` (ruling R4).** Hoje Empresas exige `painel.ver`, que o CEO e os gestores têm e o atendente não. O atendente continua vendo as pessoas das filas dele em Contatos e na Fila de leads.

- **Opção A, manter (RECOMENDADO):** a tela mostra contagens por conta e por jornada, que são visão de gestão; a Fase 2 não precisa do atendente ali.
- **Opção B, liberar ao atendente:** dar a ele uma capacidade nova de leitura de Empresas (uma linha na matriz de capacidades e um teste), com as contagens recortadas pelas filas dele.
