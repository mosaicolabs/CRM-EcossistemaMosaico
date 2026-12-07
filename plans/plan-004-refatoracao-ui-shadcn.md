# Plano 004 — Refatoração da UI do CRM (shadcn/ui) com Contatos e Empresas

Criado em 2026-12-06. Status: **aprovado pelo usuário em 06/12/2026 (D7 abas por jornada, D9 código de frente), em execução por subagentes (Sonnet alto).**

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans. Um subagente por tarefa, revisão entre tarefas e revisão final do branch (Opus). Os passos usam caixas `- [ ]`. Execução: **Sonnet, esforço alto** (orquestração do usuário).
>
> Antes de escrever componente, carregue a skill `shadcn` (oficial, `shadcn-ui/ui@shadcn`, se instalada) ou consulte a documentação do shadcn/ui pelo Context7. Antes de API nova, carregue `security-best-practices`. Ao fim de cada tarefa de tela, rode a skill `web-design-guidelines` nos arquivos alterados.

**Goal:** trocar a pele do CRM pelo padrão shadcn/ui (Radix), com fonte Geist e ícones Lucide, alertas e toasts consistentes, mensagens de erro em linguagem de cliente, e duas telas novas no modelo do Atomic CRM: **Contatos** (pessoas captadas pela Renda Mosaico, por `/para-empresas` e pelos parceiros) e **Empresas** (contas do portfólio, com os afiliados de cada uma), deixando o caminho pronto para a Fase 2.

**Architecture:** os primitivos shadcn entram em `packages/ui` (código copiado e adaptado, variante Radix), presos aos tokens Mosaico. O app `apps/crm` troca a casca (sidebar do shadcn) e passa a usar um tratador único de ações (toast ou alerta) e um catálogo de mensagens amistosas indexado por `codigo` e `motivo`. Contatos e Empresas são **telas de leitura** sobre o que já existe: leads por jornada (módulo `atendimento`) e contas (módulo `catalogo`), sem fundir jornadas.

**Tech Stack:** React 19, Vite 8, Tailwind 4, `radix-ui` 1.8.1, shadcn/ui (Radix), `lucide-react`, `sonner`, `@fontsource-variable/geist` e `@fontsource-variable/geist-mono`, TanStack Table/Query, React Router. API: Express 5, Prisma 7, Zod 4.

**Spec:** `docs/spec.md` (§6.10 telas, §6.11 painel), `docs/05-design-system.md`, `docs/adr-001-stack.md`, `plans/plan-001-plano-mestre.md` (Fase 2 e Fase 4), e as referências de interface abaixo.

## Referências de interface (do pedido do usuário)

| Prioridade | Referência | O que aproveitar | O que **não** fazer |
| --- | --- | --- | --- |
| 1. Implementar com | shadcn/ui oficial, variante Radix: [Button](https://ui.shadcn.com/docs/components/radix/button), [Sheet](https://ui.shadcn.com/docs/components/radix/sheet), [instalação](https://ui.shadcn.com/docs/installation), Sidebar | Código-base de botões, painel lateral e sidebar; tokens, ícones e nomes Mosaico | Não usar o tema neutro padrão nem cores fora da paleta |
| 2. Modelo visual | [Shadcn Admin](https://shadcn-admin.netlify.app/) ([tarefas](https://shadcn-admin.netlify.app/tasks), código MIT `satnaing/shadcn-admin`) | Sidebar recolhível, cabeçalho, densidade da tabela, busca alinhada aos filtros, ação principal no topo à direita. A tela **Chats** é a referência da Inbox da **Fase 4** (T4.5) | Não clonar o template; sem tema escuro, sem telas de demonstração |
| 3. Referência comercial | [Atomic CRM](https://marmelab.com/atomic-crm-demo/) (MIT `marmelab/atomic-crm`): [deals](https://marmelab.com/atomic-crm-demo/#/deals), [contacts](https://marmelab.com/atomic-crm-demo/#/contacts), [contact show](https://marmelab.com/atomic-crm-demo/#/contacts/455/show), companies | Quadro do funil com etapas distinguíveis; lista de contatos com iniciais, origem, última atividade e filtros; ficha com linha do tempo e coluna de dados; empresas em cartões com contagens | Não importar backend, entidades, regras de venda nem dados de demonstração |

## Decisões

Registradas com a etiqueta de `docs/../GOVERNANCA` (OFICIAL, DEFINIDO, RECOMENDADO, PENDENTE).

| # | Decisão | Etiqueta |
| --- | --- | --- |
| D1 | **Fonte Geist** (sans) e **Geist Mono** (números e códigos) no CRM, no lugar da Work Sans. Auto-hospedadas pelos pacotes `@fontsource-variable/*` (OFL, arquivos dentro do bundle, sem Google Fonts). **Vale só para o CRM**; site, landings e materiais seguem com Work Sans | DEFINIDO pelo usuário em 06/12/2026 |
| D2 | **Ícones Lucide** (os do shadcn/ui e do Atomic CRM), no lugar do Phosphor duotone. `@phosphor-icons/react` sai do bundle (conferido no build). Só no CRM | DEFINIDO pelo usuário em 06/12/2026 |
| D3 | Marca preservada: laranja `#F25017` como `--primary`, apoio `#FB8627`, branco; logotipos só os SVGs de `marca/logotipos/`; sem gradiente, neon, ciano ou roxo; texto sobre laranja continua `#141414` (contraste) | OFICIAL |
| D4 | Primitivos shadcn ficam com os **nomes originais em inglês** (`Button`, `Sheet`, `Alert`…) em `packages/ui`, para atualizar a partir do registro sem renomear. Componentes de domínio seguem em português (`BadgeEtapa`, `CartaoEmpresa`). `Botao` e `PainelLateral` são removidos ao fim da migração | RECOMENDADO |
| D5 | Erros: o cliente **nunca** vê texto vindo do servidor. A API passa a mandar `detalhes.motivo` (código estável) em todo `CONFLITO` e `detalhes.campo` em `VALIDACAO`; o CRM traduz por um catálogo. Código desconhecido cai num texto genérico. O `requestId` sai do texto e vira o botão discreto "Copiar código para o suporte", só em falha do servidor (5xx) | RECOMENDADO |
| D6 | Onde cada aviso aparece: **toast** (Sonner) para resultado de ação (salvou, moveu, falhou ação de linha); **alerta inline** (`Alert`) para erro de formulário (junto do campo, foco no primeiro) e falha ao carregar página (com "Tentar de novo"); **AlertDialog** para confirmar exclusão (substitui `window.confirm`). Toast nunca leva dado pessoal | RECOMENDADO |
| D7 | **Contatos** = a base de pessoas captadas, separada por jornada em abas (Afiliados, Empresas, Compradores de parceiros); cada linha é um lead, sem fundir pessoas entre jornadas (regra 4 do workspace). A ficha do contato é a ficha do lead redesenhada (`/leads/:id`). "Fila de leads" continua sendo a tela de trabalho do dia | RECOMENDADO |
| D8 | **Busca por nome, e-mail ou telefone vai no corpo de um `POST`**, nunca na URL nem em log; filtros sem dado pessoal (jornada, etapa, conta, campanha, responsável, página) ficam na URL | RECOMENDADO (regra de dados pessoais) |
| D9 | **Empresas** = contas do catálogo (`PARCEIRO` e `INTERNA`). Para ligar afiliados a cada empresa, a conta ganha `codigoFrente` (único, opcional), o mesmo código das frentes da Renda Mosaico (`radio`, `canella`, `avenos`, `free`, `bravite`). Antes da Fase 2 a aba mostra **afiliados interessados** (frente ou "Quero indicar"); os **afiliados aprovados** por empresa chegam com a T2.3 | RECOMENDADO |
| D10 | A aba Afiliados de uma empresa só aparece para CEO e Gestor de afiliados (jornada da Mosaico). Gestor de parceiro vê só compradores das contas da carteira | RECOMENDADO |
| D11 | Funil em **quadro** (estilo Atomic deals) como alternância "Lista / Quadro" na Fila de leads, com etapas diferenciadas pela `categoriaBase` (rótulo e ícone, nunca só cor). Mover etapa pelo menu "Mover para…" do cartão; **sem arrastar** nesta entrega | RECOMENDADO |
| D12 | Sem tema escuro, sem paleta de comandos (⌘K) e sem tela de chat nesta entrega (YAGNI). O layout do chat do Shadcn Admin fica registrado em `docs/05` como referência da T4.5 | RECOMENDADO |
| D13 | Branch `ui-shadcn` criado a partir de `fase-1-captura-fila` (o PR da Fase 1 ainda está aberto); o PR deste plano aponta para `main` depois do merge da Fase 1 | RECOMENDADO |
| D14 | Textos de interface em português com **caixa de frase** ("Salvar fila", não "Salvar Fila"), adaptando a regra de caixa de título das diretrizes, que é do inglês | RECOMENDADO |

- **Agente responsável:** `frontend-crm` (Tarefas A, B, D, E, F e a parte de tela de C, G e H). `backend-dados`: parte de API de C, G e H. `arquiteto`: Tarefa I.
- **Apoio:** `guardiao-da-marca` em A, D e H; `revisor-seguranca` em C, G e H (dados pessoais e escopo); `qa` no BrowserOS neo em D a H.

## Global Constraints

- Docker local apenas (`crm-operacao-mosaico`: db, api 127.0.0.1:3333, worker, crm 127.0.0.1:5280). Sem servidor de preview próprio, sem VPS, sem deploy.
- Validação de tela no **BrowserOS neo**, nunca Playwright; 1280 e 1440 px, e 390 px para a sidebar no celular.
- Segredos nunca em código, commit, docs ou `VITE_*`. Dado pessoal nunca em log, URL, toast, evento ou `VITE_*`. Não ler `.env`.
- Contraste WCAG AA (o teste `tokens.test.ts` continua valendo); foco visível em tudo; `prefers-reduced-motion` respeitado; ícone decorativo com `aria-hidden`, botão só com ícone com `aria-label`.
- Não inventar dado: o que faltar vira `[PENDENTE]`; exemplos marcados `EXEMPLO FICTÍCIO`.
- Dependências novas só as listadas no Tech Stack, cada uma justificada no `progress.md`. `@phosphor-icons/react` e os arquivos Work Sans saem do CRM.
- Um commit por tarefa no branch; push e PR só com autorização. Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- `pnpm turbo run lint typecheck test build` verde e teste de arquitetura cobrindo os módulos.

## Review Focus

1. **Busca com dado pessoal** (nome, telefone, e-mail) → nunca aparece na URL, no histórico do navegador, em log da API ou no toast. Teste na Tarefa G.
2. **Atendente ou gestor de parceiro em Contatos/Empresas** → vê exatamente o que já vê na fila (escopo do servidor); a aba Afiliados não existe para eles; abrir a URL de uma empresa fora da carteira dá 404. Testes nas Tarefas G e H.
3. **Erro novo ou sem `motivo`** (código que o catálogo não conhece, corpo vazio, HTML de proxy, sem rede) → texto genérico amistoso, nunca a mensagem crua do servidor. Teste na Tarefa C.
4. **Lead antigo sem nome ou com nome muito longo** → iniciais com fallback, texto truncado com o nome completo acessível; nada quebra o layout. Testes nas Tarefas F e G.
5. **Vários erros seguidos** (clique duplo, rede caindo) → no máximo um toast por ação, toasts anunciados por `aria-live`, e o botão bloqueado enquanto a requisição corre. Teste na Tarefa C.

---

## Inventário: o que o CRM tem hoje × os modelos

| Hoje (Fase 1) | Arquivos | Modelo | Mudança nesta entrega |
| --- | --- | --- | --- |
| Menu lateral fixo com grupos (Início, Painel, Operação, Configuração) filtrado por capacidade | `app/menu-lateral.tsx`, `app/navegacao.ts`, `app/casca.tsx` | Sidebar do Shadcn Admin | Sidebar shadcn recolhível (ícones), versão `Sheet` no celular, cabeçalho com sino e menu do perfil |
| Botão, campos, tabela, painel lateral, estados vazio/erro/carregando próprios | `packages/ui/src/componentes/*` | shadcn/ui Radix | Trocar por primitivos shadcn presos aos tokens |
| Erro inline `AlertaErro` com texto do servidor no `CONFLITO` e código da ocorrência no texto | `componentes/erro-legivel.tsx` (15 telas) | — | Catálogo de mensagens + toasts + alertas (D5, D6) |
| `window.confirm` para excluir | `pagina-catalogo.tsx:58`, `funil-detalhe.tsx:178` | AlertDialog | AlertDialog |
| Fila de leads (tabela, filtros, paginação) e Minhas tarefas | `paginas/operacao/*` | Tarefas do Shadcn Admin; deals do Atomic | Tabela no padrão (busca + filtros facetados + ação principal); alternância Lista/Quadro |
| Ficha do lead (dados, etapa, tarefa, notas, linha do tempo, relacionados) | `ficha-lead.tsx`, `acoes-lead.tsx` | Contact show do Atomic | Cabeçalho com iniciais e etapa; coluna principal (linha do tempo, notas, próxima ação); coluna lateral (dados, origem, responsável) |
| Configuração: contas, ofertas, campanhas, nichos, landings, chaves, filas, funis, usuários | `paginas/configuracao/*` | Tarefas do Shadcn Admin | Mesmo padrão de tabela e `Sheet` para criar/editar |
| Painel (funil e equipe, Recharts) | `paginas/painel/*` | — | Só pele (cartões, tooltip shadcn, fonte) |
| — | — | Contacts do Atomic | **Novo:** `/contatos` por jornada |
| Contas só como cadastro | `configuracao/contas.tsx` | Companies do Atomic | **Novo:** `/empresas` e `/empresas/:id` |
| — | — | Chats do Shadcn Admin | Fase 4 (fora) |

---

## Tarefa A — Fundação visual: Geist, Lucide e tokens shadcn

**Files:**
- Modify: `packages/ui/src/estilos/tokens.css`, `packages/ui/src/estilos/fontes.css`, `packages/ui/src/estilos/base.css`, `packages/ui/package.json`, `apps/crm/package.json`
- Create: `packages/ui/components.json` (shadcn, estilo `new-york`, base Radix, `iconLibrary: "lucide"`, aliases para `packages/ui/src`)
- Delete: `packages/ui/src/fontes/WorkSans-VariableFont_wght.ttf`, `packages/ui/src/fontes/OFL.txt` (a licença da Geist vem no pacote)
- Modify: `packages/ui/src/componentes/icone.tsx` (passa a tipar `LucideIcon`)
- Test: `packages/ui/test/tokens.test.ts`, `apps/crm/test/bundle.test.ts` (novo)

**Interfaces — Produces:** variáveis shadcn em `:root` (`--background`, `--foreground`, `--card`, `--popover`, `--primary` = `#F25017`, `--primary-foreground` = `#141414`, `--secondary`, `--muted`, `--muted-foreground`, `--accent` = tint `#FEF1EC`, `--destructive` = `#B3261E`, `--border` = `#E4E4E0`, `--input` = `#858585`, `--ring` = `#F25017`, `--radius` = `0.5rem`, `--sidebar-*`, `--chart-1..5` com `#F25017`, `#FB8627` e neutros) expostas ao Tailwind por `@theme inline`; `--font-sans: "Geist Variable", Arial, sans-serif`; `--font-mono: "Geist Mono Variable", ui-monospace, monospace`. Os tokens Mosaico (`--cor-*`) continuam e as variáveis shadcn apontam para eles (fonte única).

- [ ] Teste `tokens_shadcn_apontam_para_a_marca`: `--primary` resolve para `#F25017`, `--ring` para `#F25017`, nenhum token contém `gradient`, e cada par texto/fundo listado passa AA (reaproveita o verificador atual).
- [ ] Teste `bundle_sem_phosphor_e_sem_work_sans`: depois do build, nenhum arquivo de `apps/crm/dist` contém `phosphor` nem `WorkSans`, e existe um `.woff2` da Geist.
- [ ] Rodar e ver falhar; implementar; trocar todos os imports de `@phosphor-icons/react` por `lucide-react` no CRM e no `packages/ui` (mapa de ícones no relatório); remover a dependência; rodar e ver passar.
- [ ] Atualizar `AGENTS.md` (stack: Lucide e Geist no lugar de "Phosphor duotone" e "Lucide não entra"; regra 9 de marca: "Work Sans, exceto o CRM, que usa Geist (DEFINIDO 06/12/2026)"), `docs/05-design-system.md` (tipografia, ícones, tokens shadcn) e `docs/adr-001-stack.md` (linhas Ícones e Fonte: DEFINIDO pelo usuário em 06/12/2026, só no CRM, com o motivo); `docs/02-stack.md` com as versões.
- [ ] Commit `feat(ui): fonte Geist, ícones Lucide e tokens shadcn (plano 004, Tarefa A)`.

## Tarefa B — Primitivos shadcn (Radix) em `packages/ui`

**Files:**
- Create em `packages/ui/src/componentes/ui/`: `button.tsx`, `sheet.tsx`, `alert.tsx`, `alert-dialog.tsx`, `sonner.tsx`, `input.tsx`, `label.tsx`, `select.tsx`, `textarea.tsx`, `checkbox.tsx`, `badge.tsx`, `card.tsx`, `avatar.tsx`, `tabs.tsx`, `dropdown-menu.tsx`, `popover.tsx`, `command.tsx` só se o filtro facetado precisar (senão fora), `tooltip.tsx`, `separator.tsx`, `skeleton.tsx`, `table.tsx`, `sidebar.tsx`, `breadcrumb.tsx`
- Modify: `packages/ui/src/index.ts`
- Test: `packages/ui/test/primitivos.test.tsx`

Gerar com a CLI do shadcn (`pnpm dlx shadcn@latest add … -c packages/ui`) e revisar cada arquivo: só tokens, só Lucide, foco visível, sem `transition-all` (listar propriedades), animações sob `motion-safe:`.

**Interfaces — Produces:** exports nomeados com os nomes do shadcn (D4). `Button` com `variant: "default" | "secondary" | "outline" | "ghost" | "destructive" | "link"` e `size: "sm" | "default" | "lg" | "icon"`, mais a prop `carregando?: boolean` (spinner, `aria-busy`, desabilita). `Toaster` (Sonner) configurado em `top-right`, `closeButton`, `richColors` desligado (cores dos tokens), sucesso 4 s, erro 8 s.

- [ ] Testes: `button_icon_exige_aria_label` (aviso em dev quando `size="icon"` sem `aria-label`), `button_carregando_bloqueia_clique_duplo`, `sheet_prende_foco_e_fecha_com_esc`, `alert_dialog_confirmar_e_cancelar`, `toaster_anuncia_em_aria_live`, `area_de_toque_minima_44px_no_tamanho_default` (fecha o Minor do botão de 32 px).
- [ ] FALHA → implementar → PASSA.
- [ ] Commit `feat(ui): primitivos shadcn Radix com tokens Mosaico (plano 004, Tarefa B)`.

## Tarefa C — Mensagens amistosas, toasts e alertas

**Files:**
- Modify (API): os 45 pontos que lançam `CONFLITO` (`apps/api/src/modules/**/dominio/*.ts`, `casos-de-uso/*.ts`) passam a informar `motivo`; `apps/api/src/kernel` (ou o tradutor de erro HTTP) põe `detalhes.motivo` no envelope.
- Create: `packages/contracts/src/erros.ts` — `MOTIVOS_ERRO` (lista `as const` de todos os motivos) e o tipo `MotivoErro`.
- Create: `apps/crm/src/erros/mensagens.ts`, `apps/crm/src/erros/usar-acao.ts`, `apps/crm/src/erros/alerta-carregamento.tsx`
- Delete: `apps/crm/src/componentes/erro-legivel.tsx` (substituído; as 15 telas migram)
- Test: `apps/crm/test/erros.test.ts`, `apps/api/test/envelope-erro.test.ts`

**Interfaces — Produces:**
- `mensagemAmigavel(erro: unknown, contexto?: { acao?: string; rotuloCampo?: Record<string, string> }): { titulo: string; descricao: string; suporte?: string }` — `suporte` é o `requestId`, só em `status >= 500`.
- `useAcao<T>(fn: () => Promise<T>, opcoes: { sucesso?: string; acao: string; aoConcluir?: (r: T) => void }): { executar: () => void; carregando: boolean }` — toast de sucesso ou de erro (um por execução, `id` estável por ação), bloqueio durante a requisição.
- `<AlertaCarregamento erro aoTentarNovamente />` para falha ao carregar página.
- Catálogo: uma entrada por `codigo` (`VALIDACAO`, `NAO_ENCONTRADO`, `SEM_PERMISSAO`, `LIMITE`, `SEM_SESSAO`, `SEM_RESPOSTA`, `INDISPONIVEL`, `DESCONHECIDO`) e uma por `motivo`. Texto: o que aconteceu + o que fazer, na voz da marca ("Não deu para ativar a chave: a fila ainda não tem quem atenda. Inclua um atendente ativo na fila e tente de novo.").

- [ ] Testes (CRM): `todo_motivo_tem_mensagem` (percorre `MOTIVOS_ERRO`), `mensagem_do_servidor_nunca_aparece` (erro com `mensagem: "SQL xyz"` gera só texto do catálogo), `codigo_desconhecido_vira_texto_generico`, `request_id_so_em_falha_do_servidor`, `campo_aparece_pelo_rotulo_e_nao_pelo_nome_tecnico`, `acao_com_clique_duplo_gera_um_toast`, `toast_nao_contem_dado_pessoal` (mensagem montada só do catálogo).
- [ ] Testes (API): `conflito_sempre_tem_motivo` (varre os casos de uso com um erro de cada tipo) e `envelope_nao_vaza_stack_nem_sql`.
- [ ] FALHA → implementar → PASSA. Migrar as 15 telas: erro de formulário vira `Alert` junto do campo com foco no primeiro erro; ação de linha vira toast; exclusão usa `AlertDialog`.
- [ ] Commit(s) `feat(api): motivo estável nos conflitos` e `feat(crm): mensagens amistosas, toasts e alertas (plano 004, Tarefa C)`.

## Tarefa D — Casca nova: sidebar, cabeçalho e perfil

**Files:**
- Modify: `apps/crm/src/app/casca.tsx`, `apps/crm/src/app/navegacao.ts`, `apps/crm/src/app/logo.tsx`, `apps/crm/src/componentes/sino-avisos.tsx`, `apps/crm/src/main.tsx` (monta `Toaster`)
- Delete: `apps/crm/src/app/menu-lateral.tsx`
- Create: `apps/crm/src/app/barra-lateral.tsx`, `apps/crm/src/app/menu-perfil.tsx`
- Test: `apps/crm/test/casca.test.tsx` (ajustar), `apps/crm/test/barra-lateral.test.tsx`

**Interfaces — Consumes:** `menuPara(capacidades)` (sem mudar a assinatura). **Produces:** menu com os grupos "Visão geral" (Início, Painel), "Operação" (Fila de leads, Minhas tarefas, Fila reserva), "Relacionamento" (Contatos, Empresas — novos, Tarefas G e H) e "Configuração".

Cabeçalho da sidebar: `mosaico-icon_bg.svg` (oficial) + "CRM Operação" em texto; recolhida, só o ícone. Cabeçalho da página: botão de recolher, breadcrumb, sino de avisos, menu do perfil (nome, perfil, disponibilidade, Sair). Estado recolhido lembrado em cookie/`localStorage` só com `true/false`. Link "Pular para o conteúdo".

- [ ] Testes: `menu_mostra_so_itens_das_capacidades` (mantido), `sidebar_recolhida_mantem_rotulos_acessiveis` (tooltip e `aria-label`), `no_celular_menu_abre_em_sheet`, `pular_para_conteudo_e_o_primeiro_foco`, `item_ativo_tem_aria_current`.
- [ ] FALHA → implementar → PASSA. `guardiao-da-marca` revisa (logo, cores, texto).
- [ ] Commit `feat(crm): casca com sidebar shadcn (plano 004, Tarefa D)`.

## Tarefa E — Tabelas no padrão Shadcn Admin e telas de configuração

**Files:**
- Create: `apps/crm/src/componentes/tabela-dados/` (`tabela-dados.tsx`, `barra-ferramentas.tsx`, `filtro-facetado.tsx`, `paginacao.tsx`, `acoes-linha.tsx`)
- Modify: `paginas/configuracao/*` (todas), `paginas/operacao/minhas-tarefas.tsx`, `componentes/formulario-esquema.tsx` (Sheet para criar/editar), `componentes/selecao-multipla.tsx`
- Delete: `componentes/paginacao.tsx` antigo, `packages/ui/src/componentes/{botao,painel-lateral,tabela,campo,campo-filtro}.tsx` ao fim
- Test: `apps/crm/test/tabela-dados.test.tsx` e os testes existentes das telas

**Interfaces — Produces:** `TabelaDados<T>({ colunas, dados, total, pagina, aoMudarPagina, filtros, busca?, acaoPrincipal?, vazio })` sobre TanStack Table 9. Filtros sem dado pessoal sincronizados com a URL (`useSearchParams`); números em `tabular-nums` (Geist Mono só em códigos e protocolos).

- [ ] Testes: `filtros_ficam_na_url_e_voltam_ao_recarregar`, `limpar_filtros_volta_ao_estado_inicial`, `acoes_da_linha_em_menu_com_rotulo_acessivel`, `estado_vazio_com_acao_principal`, `texto_longo_trunca_com_titulo_completo`.
- [ ] FALHA → implementar → PASSA → migrar as telas → testes existentes verdes.
- [ ] Commit `feat(crm): tabelas e configuração no padrão shadcn (plano 004, Tarefa E)`.

## Tarefa F — Fila de leads (Lista e Quadro) e ficha do lead

**Files:**
- Modify: `paginas/operacao/fila-leads.tsx`, `ficha-lead.tsx`, `acoes-lead.tsx`, `packages/ui/src/componentes/badge-etapa.tsx`
- Create: `paginas/operacao/quadro-funil.tsx`, `componentes/iniciais.tsx`
- Test: `apps/crm/test/quadro-funil.test.tsx`, `apps/crm/test/ficha-lead.test.tsx`

**Interfaces — Consumes:** `GET /atendimento/leads` (filtro por funil/etapa já existe), `GET /funis/:id`, `POST /leads/:id/etapa`. **Produces:** `Iniciais({ nome?: string | null })` (fallback "?"), `BadgeEtapa` com ícone por `categoriaBase` (Novo, Em andamento, Ganho, Perdido).

Quadro: uma coluna por etapa do funil filtrado (o quadro exige escolher um funil), cabeçalho com nome, categoria e contagem; cartão com iniciais, nome, oferta, responsável e prazo; "Mover para…" no menu do cartão (Perdido continua pedindo motivo). Ficha no layout do Atomic: cabeçalho (iniciais, nome, jornada, etapa, responsável, ações), coluna principal (próxima ação, notas, linha do tempo), coluna lateral (contato, dados da jornada, origem e UTM, relacionados).

- [ ] Testes: `quadro_agrupa_por_etapa_na_ordem_do_funil`, `mover_para_perdido_pede_motivo`, `cartao_sem_nome_mostra_iniciais_de_fallback`, `etapa_tem_rotulo_e_icone_alem_da_cor`, `alternancia_lista_quadro_fica_na_url`, `ficha_mantem_regra_de_concluir_com_proxima_acao`.
- [ ] FALHA → implementar → PASSA.
- [ ] Commit `feat(crm): quadro do funil e ficha no novo layout (plano 004, Tarefa F)`.

## Tarefa G — Contatos

**Files:**
- Create (API): `apps/api/src/modules/atendimento/casos-de-uso/buscar-contatos.ts`, rota `POST /api/crm/v1/atendimento/contatos/busca` em `entrada/`
- Create (contrato): `packages/contracts/src/contatos.ts` — `ConsultaContatos` e `RespostaContatos`
- Create (CRM): `paginas/relacionamento/contatos.tsx`, `apps/crm/src/api/contatos.ts`; rota `/contatos` com capacidade `leads.ver`
- Test: `apps/api/test/contatos.test.ts`, `apps/crm/test/contatos.test.tsx`

**Interfaces — Produces:**
- `ConsultaContatos = { jornada: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO"; busca?: string (2–80 caracteres); contaId?: uuid; frente?: código de frente; etapaCategoria?: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO"; responsavelId?: uuid; pagina: number ≥ 1 }` (corpo do `POST`, D8).
- `RespostaContatos = { itens: { leadId, nome: string | null, rotuloSecundario: string | null (cidade/UF do afiliado, empresa do lead de empresa, conta do comprador), conta, oferta, etapa: { nome, categoriaBase }, responsavel: string | null, ultimaAtividadeEm: ISO, origem: string | null }[], total, pagina }` — sem telefone nem e-mail na lista (ficam na ficha).
- Usa o mesmo escopo de visibilidade da Fila de leads (reaproveitar a regra, não duplicar).

Tela: abas por jornada (só as que o perfil enxerga), busca com espera de 300 ms, filtros facetados, linhas com iniciais, nome, rótulo secundário, etapa, responsável, "última atividade há X" (`Intl.RelativeTimeFormat`). Clique abre `/leads/:id`.

- [ ] Testes (API): `busca_respeita_o_escopo_do_perfil`, `jornadas_nao_se_misturam_na_resposta`, `busca_nao_aparece_no_log` (logger espião), `busca_curta_ou_longa_e_recusada`, `gestor_parceiro_nao_consulta_jornada_afiliado`.
- [ ] Testes (CRM): `busca_vai_no_corpo_e_nao_na_url`, `aba_so_das_jornadas_do_perfil`, `nome_ausente_ou_longo_nao_quebra_a_linha`.
- [ ] FALHA → implementar → PASSA. `revisor-seguranca` revisa.
- [ ] Commit `feat: contatos por jornada (plano 004, Tarefa G)`.

## Tarefa H — Empresas do portfólio

**Files:**
- Modify (banco): migration aditiva `catalogo.conta.codigo_frente` (varchar 20, único, nulo); seed/config: o CEO preenche em Configuração › Contas (não pré-preencher com suposição; o seed só marca `EXEMPLO FICTÍCIO`).
- Create (API): visão `painel.resumo_conta` (contagens de leads abertos por jornada e de afiliados interessados por `codigo_frente`; agregados, sem dado pessoal) e rota `GET /api/crm/v1/painel/empresas` e `GET /api/crm/v1/painel/empresas/:id`; a lista de pessoas vem de `POST /atendimento/contatos/busca` com `contaId` ou `frente` (Tarefa G).
- Create (CRM): `paginas/relacionamento/empresas.tsx`, `empresa-detalhe.tsx`, `componentes/cartao-empresa.tsx`; rotas `/empresas` e `/empresas/:id` (capacidade `leads.ver`)
- Test: `apps/api/test/empresas.test.ts`, `apps/crm/test/empresas.test.tsx`

**Interfaces — Produces:** `ResumoEmpresa = { contaId, nome, tipo: "PARCEIRO" | "INTERNA", ofertas: string[], abertosPorJornada: Partial<Record<Jornada, number>>, afiliadosInteressados?: number (só CEO/gestor de afiliados) }`.

Tela: cartões (nome tipográfico, sem logo inventado; tipo; ofertas; contagens) com busca por nome da conta; detalhe com abas **Visão geral** (ofertas, campanhas, chaves ativas, nível de portal), **Compradores** (contatos `COMPRADOR_PARCEIRO` da conta), **Afiliados** (D10: interessados pela frente ou pelo "Quero indicar"; bloco "Aprovados para esta empresa" com estado vazio explicando que chega com a avaliação da Fase 2) e, para a conta `INTERNA`, **Empresas clientes** (`EMPRESA`).

- [ ] Testes (API): `resumo_respeita_carteira_do_gestor_parceiro`, `empresa_fora_da_carteira_da_404`, `afiliados_so_para_ceo_e_gestor_afiliados`, `visao_sem_dado_pessoal` (colunas da view), `codigo_frente_unico`.
- [ ] Testes (CRM): `aba_afiliados_ausente_para_gestor_parceiro`, `aprovados_mostra_estado_vazio_da_fase_2`, `conta_sem_codigo_frente_explica_como_ligar`.
- [ ] FALHA → implementar → PASSA. `guardiao-da-marca` e `revisor-seguranca` revisam.
- [ ] Commit `feat: empresas do portfólio com afiliados por frente (plano 004, Tarefa H)`.

## Tarefa I — Fechamento, relatório da Fase 1 e abertura da Fase 2

- [ ] Pele aplicada ao Painel e às telas restantes (início, entrar, sem acesso, sem permissão, configuração ausente) e `web-design-guidelines` rodado em `apps/crm/src` sem pendência aberta.
- [ ] BrowserOS neo, 1280/1440/390: roteiro da Fase 1 completo na nova UI (chave → lead → fila → etapa → tarefa), Contatos (busca não aparece na URL), Empresas (abas por perfil), toasts e alertas (forçar erro de validação, conflito e falha de rede), sidebar recolhida e no celular, console limpo. Capturas fora do git.
- [ ] `docs/relatorios/fase-1.md`: o que a Fase 1 entregou, validado e **não validado**, pendências e decisões em aberto (de `progress.md` e `docs/pendencias.md`), com capturas descritas em texto.
- [ ] Gerar `plans/plan-005-fase-2-afiliados.md` (Opus, `superpowers:writing-plans`), partindo da Fase 2 do plano mestre e das telas desta entrega (ficha do afiliado, aba Afiliados da empresa, painel de afiliados), para aprovação.
- [ ] `pnpm turbo run lint typecheck test build`, `pnpm audit --audit-level high`, revisão final do branch (Opus) e uma rodada de correções. `progress.md`, `AGENTS.md`, `docs/05`, `docs/09` (rotas novas), `docs/pendencias.md`.
- [ ] Push e PR para `main` só com autorização.

## Validação (resumo)

| O quê | Como |
| --- | --- |
| Testes | `pnpm turbo run lint typecheck test build` (integração no `db` do Compose) |
| Bundle | Tarefa A: sem Phosphor e sem Work Sans no `dist`; Geist presente |
| Diretrizes | skill `web-design-guidelines` nos arquivos de cada tarefa de tela |
| Navegador | BrowserOS neo em `http://127.0.0.1:5280`, 1280/1440/390 px |
| Marca | `guardiao-da-marca` em A, D e H; checklist de 30 segundos da governança |

## Mudança durante a execução (06/12/2026, pedidos do usuário)

- **Quadro com arrastar e soltar, como no Trello** (pedido do usuário). Substitui a parte "sem arrastar" da D11. Usa `@dnd-kit/core` 6.3.1:
  - mouse com 6 px de folga e toque segurando 250 ms;
  - o cartão aparece no destino antes da resposta do servidor;
  - soltar em Perdido, ou reabrir um lead encerrado, abre a mesma folha do menu;
  - o menu "Mover para…" continua sendo o caminho pelo teclado.
- **M4 (DEFINIDO):** o gestor de afiliados não vê campanhas, chaves ativas nem nível de portal na ficha da empresa.
- **Coluna Aquisição Ativa/Passiva em Configuração › Ofertas (DEFINIDO):** fica, porque é uma tela interna do CEO.

## Riscos e reversão

| Risco | Mitigação |
| --- | --- |
| Migração das 15 telas quebrar comportamento validado na Fase 1 | Testes existentes ficam verdes a cada tarefa; roteiro da Fase 1 repetido no BrowserOS na Tarefa I |
| CLI do shadcn gerar código com cores/ícones fora da marca | Revisão arquivo a arquivo na Tarefa B; teste de tokens; `guardiao-da-marca` |
| `motivo` faltando em algum conflito novo no futuro | Teste `conflito_sempre_tem_motivo` e `todo_motivo_tem_mensagem` |
| Busca de contatos vazar dado pessoal | `POST` com corpo, teste de log e de URL, revisão de segurança |
| Chunk do Vite crescer mais | Rotas novas com `lazy`; medir no build e registrar |

**Reversão:** tudo no branch `ui-shadcn`. A única migration é aditiva (`codigo_frente` e a visão `painel.resumo_conta`); descartar o branch volta à UI da Fase 1.

## Pedido original

> Com base no nosso sistema atual, quero refatorar a parte de UI do nosso CRM, trocando também essa work sans do Sistema e esses ICONES, vamos usar os icones do Shadcn ui e Atomic ui.
> 1. Troque a fonte do CRM para a fonte do Shadcn UI que estou setando para você. 2. Implemente os Alerts + Toasts corretos e entregáveis. 3. Mensagens de Erro amistosas para o Cliente sem mostrar erros de backend e sim mensagens que eles entendam!
> (Referências: shadcn/ui Radix Button e Sheet, Sidebar, admin kit com Chat para os atendimentos futuros — shadcn-admin.netlify.app; Shadcn Admin tarefas como modelo visual; Atomic CRM deals, contacts, contact show e companies — "Contatos adquiridos" crucial para a captação da Renda Mosaico e do Para Empresas; Companies para entender os afiliados dentro de cada empresa do portfólio.)
> Analise o que temos de funcionalidades hoje x os modelos, faça o planejamento em plans/ com os agentes e docs; e assim que finalizar essa alteração, prossiga para a Fase 2, criando um relatório da Fase 1 e mostrando a nova interface já ligando com os próximos passos da Fase 2.
>
> Respostas em 06/12/2026: fonte **Geist**; troca de fonte e ícones **só no CRM**.
