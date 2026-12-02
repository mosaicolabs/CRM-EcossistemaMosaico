# Agentes do CRM Operação Mosaico

Índice dos papéis de IA do time. Cada papel tem:

- **Referência detalhada** nesta pasta (`agents/<papel>.md`): missão, quando usar, leituras obrigatórias, padrões, checklist e limites. Serve para qualquer ferramenta (Claude Code, Codex) e para pessoas.
- **Subagente nativo do Claude Code** em `../.claude/agents/<papel>.md`: resumo curto com frontmatter, que aponta para a referência daqui.

As guidelines que todos seguem estão em [../docs/README.md](../docs/README.md); as regras gerais, em [../AGENTS.md](../AGENTS.md).

## Agentes

| Agente | Use quando… | Não use para… | Referência |
| --- | --- | --- | --- |
| **arquiteto** | Gerar o plano de uma fase (`plans/plan-NNN-<fase>.md`) a partir do plano mestre; decidir onde algo mora (módulo, camada, porta); nova dependência, novo módulo, nova integração; revisar se uma tarefa implementada respeita o plano, o spec e as fronteiras | Escrever código; ajustes pontuais | [arquiteto.md](arquiteto.md) |
| **frontend-crm** | Implementar telas do CRM interno e do portal, componentes e tokens de `packages/ui`, blocos do `landing-renderer`, a ligação das telas com a API, responsividade e acessibilidade | API, banco, filas; decidir copy pública | [frontend-crm.md](frontend-crm.md) |
| **backend-dados** | Implementar domínio, casos de uso, API, banco (Prisma, migrations), outbox, filas, webhooks e adaptadores (Clerk, Z-API, Resend, Meta, R2, Turnstile, IA, Sistema Comercial), sempre com plano aprovado | Telas; criar contas ou recursos externos | [backend-dados.md](backend-dados.md) |
| **qa** | Fechar uma tarefa ou fase: comandos de qualidade, testes de integração e roteiro no **BrowserOS neo**; conferir o Foco de revisão; reproduzir bugs | Corrigir o que encontrou (devolve com passos) | [qa.md](qa.md) |
| **revisor-seguranca** | Mudanças em autenticação, perfis, portal, porta pública, webhooks, dados pessoais, LGPD, bot, dependências, Docker, VPS, Cloudflare e variáveis; antes de qualquer publicação | Ajuste visual sem dados nem infra | [revisor-seguranca.md](revisor-seguranca.md) |

**Do workspace (fora desta pasta, sem duplicar aqui):** `guardiao-da-marca` (`Produtos-Mosaico/.claude/agents/guardiao-da-marca.md`; a partir desta pasta, `../../.claude/agents/guardiao-da-marca.md`) revisa marca, copy, fatos e a estratégia Ativo/Passivo. Use-o **sempre** que houver UI ou texto visível ao público: portal, bot, modelos de e-mail e WhatsApp, landings. Para escrever esses textos, o workspace também tem o `copy-comercial`.

## Execução por subagentes (DEFINIDO pelo usuário, 02/12/2026)

Neste produto, **um subagente implementa cada tarefa e outro subagente revisa** antes de a próxima começar; no fim da fase há uma revisão do branch inteiro. Diferente do Site-Mosaico (onde o backend era do Codex), aqui o `backend-dados` **implementa** API, banco e integrações quando há plano aprovado. Detalhes em [../docs/12-fluxo-de-trabalho.md](../docs/12-fluxo-de-trabalho.md).

## Fluxo típico

```text
pedido ─► arquiteto (plan-NNN da fase) ─► aprovação do usuário
            para cada tarefa:
              ├─► backend-dados (domínio, API, banco, integrações) ─┐
              └─► frontend-crm (telas, packages/ui, landings)    ─┤
                                                                   ├─► revisão por outro subagente
                                                                   │     ├─ arquiteto (plano, spec, fronteiras)
                                                                   │     ├─ revisor-seguranca (se toca dados, auth, infra, deps)
                                                                   │     └─ guardiao-da-marca (se há UI ou texto público)
                                                                   ├─► correções ─► nova revisão
                                                                   └─► qa (testes + BrowserOS neo) ─► progress.md
            fim da fase ─► revisão final do branch ─► relatório ao usuário
```

Tarefa pequena (um ajuste de tela): `frontend-crm` → revisão → `qa` → `progress.md`.

## Como chamar

- **Claude Code:** peça pelo nome ("use o subagente qa para validar a T1.7") ou deixe o Claude escolher pela descrição. Os subagentes ficam em `../.claude/agents/`. O `guardiao-da-marca` fica disponível com a sessão aberta em `Produtos-Mosaico/`.
- **Codex e outras ferramentas:** indique o arquivo de referência desta pasta como instrução do papel (por exemplo, "siga `agents/backend-dados.md`").

## Regras comuns a todos os agentes

1. Leia `AGENTS.md`, o plano da tarefa, `progress.md` e o trecho do spec e do plano mestre da tarefa antes de agir.
2. Os nomes do domínio e os testes de aceitação do plano mestre são o contrato: não renomeie nem pule.
3. Não invente preço, comissão, prazo, contato, CNPJ, URL, texto jurídico ou número: use `[PENDENTE]`.
4. Jornadas separadas, isolamento do parceiro e "venda só com registro de quem tem autoridade" valem em todo código e toda revisão.
5. Valide no BrowserOS neo, nunca no Playwright; nunca limpe todos os cookies do navegador.
6. Commit, push, PR, deploy, recursos externos e apagar dados exigem aprovação humana.
7. Quem implementou não revisa o próprio trabalho.
8. Registre o que foi feito e o que **não** foi validado em `progress.md`.

## Manutenção

Ao mudar um papel, atualize a referência daqui e o resumo em `../.claude/agents/` juntos. Um papel novo entra nesta tabela, no `../AGENTS.md` e, se for usado no Claude Code, em `../.claude/agents/`.
