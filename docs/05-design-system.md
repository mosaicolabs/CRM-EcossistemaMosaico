# 05 — Design system

Como o CRM interno, o portal e as landings usam a marca Mosaico numa interface de uso prolongado. Não há Figma: a UI segue este documento, o [spec §7](spec.md) e a marca. Fonte de verdade da marca: `../../marca/manual-mosaico.html` e `../../docs/MARCA.md`; em divergência, o manual vence este resumo. Tudo aqui é **planejado** para a T0.5 (tokens, componentes base e casca do CRM).

## Princípios

- **Cores do institucional transferidas para o sistema, em versão suave para uso prolongado** (DEFINIDO).
- Base clara e neutra na maior parte da tela; o laranja marca o que importa (RECOMENDADO).
- Tela **densa e legível**: tabelas, filtros e painéis laterais. Modo claro primeiro; modo escuro fica para depois (a referência será `../../../Sistema-Propostas-kanban/docs/19-tema-dark-mosaico.md`).
- Proibidos por regra da marca: **neon, ciano, roxo, gradientes artificiais, glow "tech"** e caixa alta com espaçamento de letras decorativo em títulos ou menus.
- Cor nunca é o único meio de informar: todo status tem texto ou ícone ([08](08-acessibilidade-e-responsividade.md)).

## Cores

Tokens em `packages/ui` (nomes finais na T0.5). Neutros e status são **tokens funcionais**, não cores de marca; podem partir de `../../marca/tokens-referencia.json`, que são tokens funcionais da POC do site.

| Papel | Valor | Natureza | Uso |
| --- | --- | --- | --- |
| Ação principal / ativo / foco | `#F25017` | OFICIAL | Botão primário, item ativo do menu, anel de foco, área do logo |
| Apoio | `#FB8627` | OFICIAL | Destaques suaves, em superfícies; nunca como texto sobre branco (2,46:1) |
| Tints de laranja | Derivados de `#F25017`/`#FB8627` sobre branco | Funcional (RECOMENDADO) | Linha selecionada, filtro ativo, fundo de badge. Valores `[PENDENTE: T0.5]` |
| Fundo, superfície, borda, borda de campo | Neutros claros | Funcional | Partir de `bg`, `surface`, `border`, `border-input` do `tokens-referencia.json` |
| Texto, texto secundário | Neutros escuros | Funcional | Partir de `text` e `text-muted` do `tokens-referencia.json` |
| Grafite | Neutro escuro | Funcional | Menu lateral escuro (opcional) e área do logo; partir de `dark` |
| Sucesso, aviso, erro, info | Tons sóbrios, sem neon | Funcional | Status, alertas, badges. Partir de `success` e `danger`; aviso e info `[PENDENTE: T0.5]` (info nunca ciano) |

Contraste já medido (WCAG, sobre os valores citados):

| Combinação | Razão | Uso permitido |
| --- | --- | --- |
| Branco sobre `#F25017` | 3,54:1 | Só texto grande (≥ 24px, ou ≥ 18,66px em negrito) e ícones |
| Tinta escura `#171C19` (`dark`/`on-accent`) sobre `#F25017` | 4,88:1 | Texto de qualquer tamanho sobre laranja |
| Tinta escura `#171C19` sobre `#FB8627` | 7,02:1 | Texto sobre o laranja de apoio |
| `#F25017` sobre branco | 3,54:1 | Anel de foco, bordas e ícones (≥ 3:1); **não** para texto pequeno |
| `accent-ink` `#A73510` sobre `#FAFAF8` | 6,36:1 | Texto de destaque ou link em laranja escuro (funcional, não é cor de marca) |
| `text` `#202821` sobre `#FAFAF8` | 14,49:1 | Texto padrão |
| Branco sobre `#171C19` | 17,26:1 | Texto sobre o grafite |

**Texto do botão primário:** branco sobre `#F25017` não passa AA no tamanho de botão de uma tela densa. RECOMENDADO: texto em tinta escura sobre o laranja. A escolha final sai do teste `contraste_AA_dos_tokens` na T0.5, com o designer (ver [pendências](pendencias.md)).

## Tipografia

- **Geist** (texto) e **Geist Mono** (números e códigos) no CRM, **DEFINIDO pelo usuário em 06/12/2026, só no CRM**: site, landings e materiais da marca seguem com Work Sans. Auto-hospedadas pelos pacotes `@fontsource-variable/geist` e `@fontsource-variable/geist-mono` (OFL; a licença vem no pacote; os `.woff2` entram no bundle; fallback `Arial, sans-serif`). Nada de Google Fonts nem CDN. O script `check:bundle` falha se faltar o `.woff2` da Geist ou se sobrar `WorkSans` no `dist`.
- Tokens de fonte: `--fonte-sans` (`"Geist Variable"`) e `--fonte-mono` (`"Geist Mono Variable"`), expostos ao Tailwind como `font-sans` e `font-mono`.
- Pesos: **400** texto, **500** interações, **600** ênfase, **700** títulos (a Geist variável cobre 100 a 900).
- Escala de partida: a do `tokens-referencia.json` (12, 14, 16, 20, 32px). Tamanhos finais na T0.5, pensados para tela densa.
- Números em tabelas e KPIs alinhados: `font-mono` ou `tabular-nums` (a Geist oferece algarismos tabulares); senão, alinhar à direita.
- Montserrat é material legado e não entra.

## Tokens shadcn

As variáveis do shadcn/ui ficam em `packages/ui/src/estilos/tokens.css` (`:root`) e **não têm valor próprio**: cada uma aponta por `var()` para um token Mosaico (`--cor-*`), que continua sendo a fonte única. O `@theme inline` as expõe ao Tailwind (`bg-primary`, `text-muted-foreground`, `border-sidebar-border`…), e o código copiado do registro do shadcn funciona sem tema paralelo. O `packages/ui/components.json` (estilo `new-york`, `iconLibrary: "lucide"`) serve à CLI do shadcn.

| Variável shadcn | Aponta para | Valor |
| --- | --- | --- |
| `--background` / `--foreground` | `--cor-fundo` / `--cor-texto` | `#FAFAF8` / `#141414` |
| `--card`, `--popover` (e `-foreground`) | `--cor-superficie` / `--cor-texto` | `#FFFFFF` / `#141414` |
| `--primary` / `--primary-foreground` | `--cor-marca` / `--cor-texto-sobre-marca` | `#F25017` / `#141414` |
| `--secondary`, `--muted` | `--cor-divisor` | `#E4E4E0` |
| `--muted-foreground` | `--cor-texto-suave` | `#595959` |
| `--accent` | `--cor-marca-50` | `#FEF1EC` |
| `--destructive` (e `-foreground`) | `--cor-erro` / `--cor-branco` | `#B3261E` / `#FFFFFF` |
| `--border` | `--cor-divisor` | `#E4E4E0` |
| `--input` | `--cor-borda` | `#858585` (borda de campo, 3:1) |
| `--ring` | `--anel-foco` | `#F25017` |
| `--radius` | | `0.5rem` |
| `--sidebar*` | superfície, texto, marca, tint `--cor-marca-50`, divisor, anel | mesmas cores acima |
| `--chart-1` a `--chart-5` | marca, apoio `#FB8627`, grafite, texto suave, borda | só laranja e neutros |

O teste `tokens_shadcn_apontam_para_a_marca` confere que `--primary` e `--ring` resolvem para `#F25017`, que toda variável shadcn é uma `var()` para token Mosaico, que não há gradiente e que os pares texto/fundo passam em AA. O texto sobre o laranja segue `#141414`.

## Primitivos shadcn (plano 004, Tarefa B)

Em `packages/ui/src/componentes/ui/`, variante Radix (`radix-ui`), com os **nomes originais em inglês** (D4): Button, Sheet, Alert, AlertDialog, Toaster (Sonner), Input, Label, Select, Textarea, Checkbox, Badge, Card, Avatar, Tabs, DropdownMenu, Popover, Tooltip, Separator, Skeleton, Table, Sidebar, Breadcrumb. Os componentes antigos (`Botao`, `PainelLateral`, `Tabela`, `Campo*`) convivem até o fim da Tarefa F.

- **Button:** `variant` `default | secondary | outline | ghost | destructive | link`; `size` `sm | default | lg | icon`; `carregando` (spinner, `aria-busy`, ignora cliques). `size="icon"` exige `aria-label` ou `title` (aviso em dev).
- **R6 (toque):** o `default` mantém `h-9` no desktop; em `pointer: coarse`, `default`, `lg` e `icon` passam a 44 px mínimos (`pointer-coarse:min-h-11 pointer-coarse:min-w-11`).
- **Alert:** `default | destructive | success | warning | info`, com os tokens funcionais.
- **Avisos:** `<Toaster />` (monta uma vez, na Tarefa D) e `avisar.sucesso/erro/info/aviso` (4 s e 8 s). Nunca dado pessoal na mensagem.
- **Foco e movimento:** `focus-visible:ring-2 ring-ring ring-offset-2`; sem `transition-all`; animação sob `motion-safe:`. Sem tema escuro.
- **Adicionar mais:** `cd packages/ui && pnpm dlx shadcn@latest add <nome>` (precisa de rede; `components.json` aponta `ui` para `@/componentes/ui`). Depois de gerar: (1) trocar `from "cn"` por `../../lib/cn` e `@/...` por imports **relativos** (o `@/*` só existe no tsconfig do pacote, o Vite do app não o resolve); (2) tirar `dark:`; (3) conferir foco, `transition-all`, cores fora dos tokens e textos em inglês; (4) apagar dependências que a CLI acrescentar sem necessidade (`cn`, `next-themes`); (5) exportar em `src/index.ts`. Reverta mudanças que a CLI fizer em `tokens.css`.

## Ícones

- **Lucide** (`lucide-react`, imports nomeados), os mesmos ícones do shadcn/ui e do Atomic CRM (**DEFINIDO pelo usuário em 06/12/2026, só no CRM**). O Phosphor duotone saiu do bundle (conferido por `check:bundle`). Uso pelo wrapper `Icone` de `packages/ui`.
- Traço regular (`strokeWidth` 2, padrão do Lucide), cor herdada do texto (`currentColor`).
- Ícone decorativo: `aria-hidden`. Botão só com ícone: `aria-label` e dica visível ao focar.
- Ícones não substituem o logo nem marcas de terceiros. Logos de parceiros não são inventados: use o nome tipográfico (`../../docs/ECOSSISTEMA.md`).

## Logo

- Só os SVGs oficiais de `../../marca/logotipos/`, copiados **sem alterar** (`viewBox`, cores e proporções intactos):
  - `mosaico-logo.svg` (horizontal, branco) para a área do logo na casca;
  - `mosaico-icon.svg` (símbolo, branco) para menu recolhido;
  - `mosaico-icon_bg.svg` (símbolo sobre laranja) como favicon.
- O logo é branco: a área do logo fica **sobre laranja `#F25017` ou grafite**. Não existe variante escura; em fundo claro, `[PENDENTE: variante do logo para fundo claro]`.
- Nunca digitar "MOSAICO" numa fonte para simular o logo. O mascote Saic não entra em CRM nem portal (material B2B).

## Layout

- **Casca do CRM:** menu lateral (recolhível) com a área do logo no topo, barra superior com busca e usuário, conteúdo principal e **painel lateral** para a ficha do lead.
- **Portal:** mesma base visual, com navegação mais simples. A Mosaico nunca aparece como selo Ativo/Passivo nem com dados de outro parceiro.
- **Espaçamento:** escala de 4px a partir do `tokens-referencia.json` (0, 4, 8, 12, 16, 24, 32, 48, 64, 96).
- **Cantos:** `[PENDENTE: designer]`. O site usa cantos retos; o `tokens-referencia.json` sugere 6px em controles e 8px em painéis. Decidir na T0.5.
- **Sombras:** só funcionais (painel lateral, menu suspenso, diálogo), nunca decorativas.
- **Breakpoints:** os padrões do Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536). Larguras prioritárias em [08](08-acessibilidade-e-responsividade.md).

## Componentes base (T0.5)

shadcn/ui adaptado em `packages/ui`, com os tokens acima e Lucide. Todos com **foco visível**.

| Componente | Variantes e regras |
| --- | --- |
| **Botão** | **Primário** (laranja, uma ação principal por área); **secundário** (neutro com borda); **ghost/terciário** (sem fundo, ações de linha e de barra); **destrutivo** (vermelho funcional, sempre com confirmação). Estados: desabilitado, carregando (mantém a largura e anuncia "carregando") |
| **Tabela** | TanStack Table: cabeçalho fixo, ordenação com `aria-sort`, paginação **no servidor**, seleção por checkbox rotulado, primeira coluna fixa quando houver rolagem horizontal, densidade compacta. Mostra a contagem de resultados |
| **Filtros** | Barra de filtros com chips removíveis e "limpar tudo". Filtros de jornada, conta, campanha, nicho, etapa, responsável, prazo estourado e morno. Na URL só entram IDs e valores fixos, **nunca nome, telefone ou e-mail** |
| **Painel lateral** | Sheet do shadcn para a ficha do lead (dados, atribuição, funil, linha do tempo, tarefa). Prende o foco, fecha com Esc, devolve o foco |
| **Badge de etapa** | Nome da etapa sempre em texto. A cor vem da `categoriaBase`: `NOVO` (tint laranja), `EM_ANDAMENTO` (info), `GANHO` (sucesso), `PERDIDO` (neutro ou erro). RECOMENDADO; ajuste na T0.5 |
| **Estado vazio** | Explica o que é a lista e o próximo passo possível (ex.: "Nenhum lead nesta fila"), sem número inventado |
| **Estado carregando** | Esqueleto com a forma do conteúdo; anúncio para leitor de tela |
| **Estado de erro** | Mensagem padronizada, ação "tentar de novo" e o `requestId` para o suporte |
| **Campo de formulário** | Rótulo visível, ajuda opcional, erro com `aria-invalid` e `aria-describedby`; máscaras com react-imask |
| **Diálogo de confirmação** | Para ações destrutivas ou irreversíveis (perder lead com motivo, bloquear portal, cancelar venda) |
| **KPI** | Valor, período e **fonte e definição** ao passar o mouse **ou focar** (spec §6.11). Métricas importadas mostram também a última sincronização. Sem dado: traço, não zero |
| **Aviso / toast** | Confirmações curtas; erros que exigem ação ficam na tela, não só no toast |

Componentes das fases seguintes (inbox no estilo WhatsApp Web, editor de blocos do mini CMS, gráficos do painel) seguem as mesmas regras e entram nos planos das fases.

## Landings

As landings dos parceiros usam a mesma base (Work Sans, `#F25017`, `#FB8627`, branco, contraste AA), com composição de página de marketing: mobile primeiro, banner de consentimento como o do site e medição só depois do aceite. O conteúdo vem dos blocos predefinidos do mini CMS, nunca de HTML livre.

## Revisão

Antes de entregar qualquer tela, componente ou texto visível ao público, rode o subagente `guardiao-da-marca` (`../../.claude/agents/guardiao-da-marca.md`) ou a skill `/revisao-marca`. Testes obrigatórios da T0.5: `contraste_AA_dos_tokens`, `nenhuma_cor_proibida` e `foco_visivel_em_todos_os_botoes` ([10](10-testes-e-qualidade.md)).
