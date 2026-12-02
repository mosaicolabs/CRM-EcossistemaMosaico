# 08 — Acessibilidade e responsividade

Meta: **WCAG 2.2 nível AA** no CRM interno, no portal e nas landings. Este documento diz como isso se aplica a uma interface densa (tabelas, filtros, inbox, painel) e quais larguras validar. Tudo **planejado**; a validação é feita no BrowserOS neo ([10](10-testes-e-qualidade.md)).

## Contraste

- Texto: ≥ 4,5:1; texto grande (≥ 24px, ou ≥ 18,66px em negrito): ≥ 3:1.
- Componentes e estados (bordas de campo, anel de foco, ícones que informam): ≥ 3:1.
- Combinações já medidas e regras do laranja em [05](05-design-system.md). Resumo: branco sobre `#F25017` (3,54:1) só em texto grande; texto pequeno sobre laranja em tinta escura; `#FB8627` nunca como texto sobre branco.
- O teste `contraste_AA_dos_tokens` (T0.5) mede todos os pares de tokens usados, inclusive status sobre os fundos.

## Teclado e foco

- **Tudo** se faz pelo teclado: filtros, tabelas, painel lateral, mover etapa, concluir tarefa, inbox, editor do CMS.
- **Foco visível** em todos os elementos interativos (anel `#F25017` sobre fundo claro; branco ou grafite sobre laranja). O teste `foco_visivel_em_todos_os_botoes` (T0.5) cobre os botões.
- **Foco não escondido** (2.4.11): barra superior fixa e painéis não podem cobrir o elemento focado.
- **"Pular para o conteúdo"** como primeiro item focável da casca.
- **Painel lateral e diálogos:** prendem o foco, fecham com Esc e devolvem o foco a quem os abriu.
- **Sem dependência de arrastar** (2.5.7): se houver arrastar etapas ou cartões, existe sempre a alternativa por botão ou menu ("Mover para…").
- **Atalhos de teclado** (inbox, navegação) não usam tecla de letra sozinha sem modificador, ou podem ser desligados e remapeados (2.1.4).
- Ordem de foco segue a ordem visual; nenhum `tabindex` positivo.

## Leitor de tela

### Tabelas (filas, leads, vendas, configurações)

- `<table>` semântico com `<caption>` (pode ser visualmente oculto) ou `aria-label`; cabeçalhos em `<th scope="col">`.
- Cabeçalhos ordenáveis são botões dentro do `<th>`, com `aria-sort` atualizado.
- Ações de linha com nome acessível que identifica a linha (ex.: "Abrir ficha do lead 2 de 30" ou o nome exibido na linha).
- Seleção por checkbox com rótulo; "selecionar todos" anuncia quantos foram selecionados.
- Ao aplicar filtros ou paginar, a contagem de resultados é anunciada numa região `aria-live="polite"`.
- Nada de grade de `div` sem papéis ARIA no lugar de tabela.

### Inbox no estilo WhatsApp Web (Fase 4)

- Três regiões com nome: "Conversas", "Conversa" e "Ficha do lead" (`<nav>`/`<section aria-label>`).
- Lista de conversas como lista; cada item diz contato, última mensagem, horário e **"N mensagens não lidas" em texto**, não só um ponto colorido.
- Mensagens da conversa aberta num `role="log"`; mensagens novas anunciadas de forma educada, sem roubar o foco.
- Cada mensagem identifica o autor em texto: contato, atendente (nome) ou **bot** (spec §6.4: respostas automáticas sempre marcadas).
- Campo de resposta rotulado; o comportamento de Enter e Shift+Enter fica documentado na própria tela.
- Mídia com alternativa em texto; áudio com indicação clara de duração.
- Uma conversa nova em outra fila não move o foco; aparece como aviso.

### Painel e KPIs

- Gráficos (Recharts) com alternativa em texto ou tabela com os mesmos números.
- Definição e fonte do KPI em dica que abre ao passar o mouse **e** ao focar, pode ser dispensada com Esc e não some quando o ponteiro passa para ela (1.4.13).
- Sem dado: traço com texto alternativo ("sem dados no período"), não zero.

### Formulários

- Rótulo visível em todo campo; erro com `role="alert"` (ou resumo de erros), `aria-invalid` e `aria-describedby`.
- Máscaras (react-imask) não atrapalham o leitor de tela nem a colagem.
- `autocomplete` correto em nome, e-mail, telefone e CEP nos formulários públicos.
- Código de verificação (input-otp) aceita colar.

## Autenticação e tempo

- Login (Clerk) aceita gerenciador de senhas e colar códigos (3.3.8).
- Sessão que vai expirar avisa antes e permite estender, sem perder o que estava sendo digitado (2.2.1).

## Movimento

- Sem animação decorativa no CRM e no portal. Transições curtas, só com `transform` e `opacity`.
- Tudo respeita `prefers-reduced-motion`. O Mac do usuário reporta "reduzir movimento"; para ver animações na validação, emule `no-preference`.

## Alvos de toque

- Regra do workspace: **≥ 44×44px** em links, botões e controles, em toda a landing e em todo o CRM e portal em 768px.
- Em desktop denso, ações secundárias dentro de linhas de tabela podem ter área visual menor, desde que a área clicável tenha **≥ 24×24px** (mínimo da WCAG 2.5.8). RECOMENDADO; confirmar com o designer na T0.5 ([pendências](pendencias.md)).

## Idioma

`lang="pt-BR"` em todos os apps e landings. Datas e números no formato brasileiro.

## Responsividade

### Matriz de larguras

| Superfície | Larguras prioritárias | Demais larguras |
| --- | --- | --- |
| **CRM interno** | 1280, 1366, 1440, 1920 e **768** (tablet) | Abaixo de 768 não é alvo desta versão, mas a tela não pode quebrar (nada sobreposto ou inacessível) |
| **Portal do parceiro** | 1280, 1366, 1440, 1920 e **768** | Igual ao CRM. Suporte a celular: `[PENDENTE: decidir se o portal precisa de mobile]` |
| **Landings** | Matriz completa do workspace: **320, 360, 390, 414, 768, 834, 1024, 1280, 1366, 1440, 1920, 2560 e 844×390** | — |

### Critérios em todas as larguras validadas

- Rolagem horizontal **da página** = 0. Tabelas largas rolam dentro do próprio contêiner, com cabeçalho e primeira coluna fixos.
- Nenhum texto cortado ou sobreposto; nenhum controle fora da tela.
- Zoom de 200% sem perda de conteúdo ou função; reflow a 320px CSS nas landings (tabelas de dados são a exceção prevista pela WCAG 1.4.10).
- **CRM em 768:** menu lateral recolhido em ícones ou em gaveta; painel lateral ocupa a tela inteira.
- **Inbox em 768 (RECOMENDADO):** uma coluna por vez (lista → conversa → ficha), com voltar visível.
- **Landings:** mobile primeiro; o formulário rola o campo ativo para cima do teclado virtual.

## Como validar

Roteiro no BrowserOS neo, com emulação de largura e de movimento, em [10](10-testes-e-qualidade.md). Na T0.5, a casca é validada em 1280, 1440 e 768; nas fases seguintes, cada plano lista as larguras e os fluxos.
