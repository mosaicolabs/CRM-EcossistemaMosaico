# Plano 005 — Fase 2: Afiliados de ponta a ponta

Criado em 2026-12-06. Status: **APROVADO em 06/12/2026** (P1 a P8 aceitas como recomendado; o usuário mandou prosseguir após o merge do PR #3). Executado no branch `fase-2-afiliados` entre 06 e 07/12/2026 (Tarefas A a H). Push e PR #4 para a `main` em 07/12/2026, com autorização do usuário.

> **Numeração:** o plano mestre pedia `plan-004-fase-2-afiliados.md`; o número 004 foi usado pela refatoração da UI. Os nomes, as regras e os testes da Fase 2 do mestre (T2.1 a T2.5) continuam sendo o contrato deste plano.
>
> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans. Um subagente por tarefa, revisão entre tarefas e revisão final do branch (Opus). Os passos usam caixas `- [ ]`. Antes de API nova, carregue `security-best-practices`; antes de tela, a skill `shadcn`; ao fim de cada tarefa de tela, `web-design-guidelines` nos arquivos alterados. Bibliotecas pelo Context7.

**Goal:** um cadastro da Renda Mosaico é avaliado no CRM (checklist, nota explicável, entrevista), recebe uma decisão (aprovar com frentes, recusar com motivo ou pedir complemento) e, quando aprovado, é marcado como liberado no Sistema Comercial Mosaico por confirmação manual. O CEO e o gestor de afiliados acompanham tudo no Painel.

**Architecture:** módulo novo `afiliados` (schema `afiliados`), como previsto em `docs/03-arquitetura.md`. Ele não lê tabelas de outros módulos: pega os dados do `LeadAfiliado` e a visibilidade pela interface pública do `atendimento`, as contas de parceiro pela do `catalogo` e o perfil pela do `acesso`. A avaliação tem estado próprio, separado da etapa do funil. A decisão emite `AfiliadoAprovado` pelo outbox (só ids). A liberação passa pela porta `SistemaComercial`, com um adaptador manual que só registra. O `painel` ganha a visão `painel.afiliados` (agregados, sem dado pessoal). As telas reaproveitam a ficha do lead, Contatos, Empresas e o Painel do plano 004.

**Tech Stack:** o que já está instalado. API: Node 24, Express 5, Prisma 7, Zod 4, pino, pg-boss. CRM: React 19, Vite 8, Tailwind 4, shadcn/ui (Radix), Lucide, Sonner, TanStack Query e Table, React Router, Recharts. **Nenhuma dependência nova prevista.** Se a D9 (CPF) entrar nesta fase, a criptografia usa `node:crypto` (AES-256-GCM), sem pacote novo.

**Spec:** `docs/spec.md` §6.5 (afiliados), §6.10 (avisos) e §6.11 (painel, bloco Afiliados); `plans/plan-001-plano-mestre.md`, Fase 2 (T2.1 a T2.5); `docs/03-arquitetura.md` (módulo `afiliados`, porta `SistemaComercial`); `docs/09-contratos-api-e-seguranca.md` (perfil `GESTOR_AFILIADOS`, CPF); `plans/plan-004-refatoracao-ui-shadcn.md` (telas de base); `docs/relatorios/fase-1.md` §8.

- **Agente responsável:** `arquiteto` coordena. `backend-dados`: Tarefas A a D e a parte de API de F. `frontend-crm`: Tarefas E e F (tela) e a tela da G. `arquiteto`: Tarefa H.
- **Apoio:** `revisor-seguranca` em A, C, D e F (dados pessoais, escopo, auditoria); `guardiao-da-marca` em E, F e G; `qa` no BrowserOS neo em E a H.

## Pré-requisitos

1. PR **mosaicolabs/CRM-EcossistemaMosaico#2** (Fase 1) com merge na `main`, ou decisão de seguir empilhado (ver P7).
2. Plano 004 fechado: revisão final do branch `ui-shadcn` e uma rodada de correções.
3. Respostas às perguntas P1 a P8 abaixo.

## Regras de produto (inegociáveis nesta fase)

- **CPF só na formalização, criptografado.** Nenhum formulário, tabela, contrato ou tela desta fase recebe CPF, salvo se o usuário escolher a opção B da P3; nesse caso, CPF só depois de `LIBERADO`, cifrado por campo com a chave fora do banco, exibido mascarado e nunca em log, evento, URL, toast ou `VITE_*`.
- **Jornadas separadas.** A avaliação existe só para leads `AFILIADO`. Aprovado não vira comprador nem empresa; nada soma jornadas sem rótulo.
- **Nada de disparo em massa.** Nenhuma ação em lote envia mensagem a afiliados. Avisos desta fase são internos (canal `CRM`). Contato com o afiliado continua manual, pelo atendente.
- **Liberação manual.** O CRM marca "aprovado, aguardando liberação"; o admin cria o usuário no Sistema Comercial Mosaico por fora e confirma no CRM. Nenhuma chamada externa. A automação é a T7.4.
- **Não inventar.** Critérios, pesos e bônus reais são **[PENDENTE]**: o seed traz só exemplos marcados **EXEMPLO FICTÍCIO**, desligados.

## Decisões

| # | Decisão | Etiqueta |
| --- | --- | --- |
| D1 | **Módulo novo `afiliados`** (schema `afiliados`), com `dominio`, `casos-de-uso`, `adaptadores`, `entrada` e `index.ts`, no padrão dos módulos da Fase 1. Lê o `LeadAfiliado` por uma porta (`LeitorDeAfiliado`) ligada à interface pública do `atendimento`; nunca lê `atendimento.lead_afiliado` direto | RECOMENDADO (docs/03 já prevê o módulo) |
| D2 | **Avaliação com estado próprio:** `EM_AVALIACAO` → `COMPLEMENTO_PEDIDO` ⇄ `EM_AVALIACAO` → `APROVADO_AGUARDANDO_LIBERACAO` → `LIBERADO`, ou `RECUSADO`. Uma avaliação por lead, criada ao abrir a avaliação na ficha (não na captação, para não acoplar a porta pública ao módulo novo). Toda transição grava histórico (quem, quando, de onde, para onde) | RECOMENDADO |
| D3 | **Ligação com o funil:** a decisão **não** move a etapa sozinha nesta fase; a ficha sugere o movimento ("Mover para uma etapa Ganho/Perdido") e o atendente ou gestor confirma pelo fluxo que já existe. Evita escolher automaticamente entre várias etapas da mesma categoria. Ver P1 | RECOMENDADO, depende da P1 |
| D4 | **Quem avalia e decide:** capacidade `afiliados.avaliar` (já existe: CEO e `GESTOR_AFILIADOS`). Atendente e gestor de parceiro não veem o bloco Avaliação e recebem 403/404 na API | RECOMENDADO (spec §6.1) |
| D5 | **Quem confirma a liberação ("admin"):** capacidade nova `afiliados.liberar`, só do CEO. Ver P2 | RECOMENDADO, depende da P2 |
| D6 | **Critérios:** `Criterio { id, nome, descricao?, ativo, ordem }`, editáveis só por quem tem `afiliados.avaliar`. Desativar não apaga: a marcação feita fica no histórico da avaliação antiga e o critério some das avaliações novas. Valor da marcação: `ATENDE`, `NAO_ATENDE`, `NAO_SE_APLICA` + observação opcional | RECOMENDADO |
| D7 | **Nota explicável e versionada:** `RegraNota` imutável por versão (`versao`, `ativa`, pesos por valor de resposta dos campos fechados do formulário: `vendas`, `segmentos`, `pagamento`, `comoConheceu`; e `bonusMorno`). Editar a regra cria uma versão nova. A nota é calculada ao abrir a avaliação e gravada com a versão; "Recalcular com a regra atual" cria uma nota nova e mantém a antiga no histórico. Sem regra ativa, a ficha mostra "Nota: [PENDENTE] — regra não configurada" | RECOMENDADO (mestre T2.2) |
| D8 | **A nota é apoio, não decide.** Nenhuma decisão automática por nota nem por checklist. Ver P4 | RECOMENDADO |
| D9 | **CPF e formalização ficam fora da Fase 2.** Nenhum campo de CPF é criado. A formalização (MEI/RPA) entra num plano próprio, com o texto jurídico aprovado. Ver P3 | RECOMENDADO (regra 7 do `AGENTS.md`) |
| D10 | **Entrevista:** registro com data, quem entrevistou e anotações em texto livre (até 4.000 caracteres). Texto livre é dado pessoal: nunca em log, evento, auditoria técnica nem toast. Sem agenda nem convite (spec §6.3: não há calendário nesta versão) | RECOMENDADO |
| D11 | **Direcionamento:** ao aprovar, escolher uma ou mais contas `PARCEIRO` ativas. A ficha sugere a conta ligada à `frente` confirmada e ao `interesse` ("morno") pelo `codigoFrente`, mas nada vem marcado sozinho | RECOMENDADO |
| D12 | **Evento e avisos:** `AfiliadoAprovado { avaliacaoId, leadId, contaIds[] }` pelo outbox, sem dado pessoal. O módulo `notificacoes` avisa no canal `CRM` o CEO e os gestores de afiliados ("aprovado, aguardando liberação"). Nada sai por e-mail ou WhatsApp | RECOMENDADO (spec §6.10) |
| D13 | **Porta `SistemaComercial`** com `liberarAfiliado(afiliado)`; adaptador `SistemaComercialManual` só devolve "registrado" e não abre rede. A confirmação grava quem, quando e uma observação opcional; **sem** campo de login ou e-mail do Sistema Comercial (dado pessoal sem necessidade) | RECOMENDADO (mestre T2.4) |
| D14 | **Telas:** bloco Avaliação na ficha do lead `AFILIADO`; filtro "Situação da avaliação" em Contatos › Afiliados (na URL, sem dado pessoal); bloco "Aprovados para esta empresa" preenchido em Empresas › Afiliados; Configuração › Critérios e Regra da nota; seção Afiliados no Painel. Nenhuma tela nova de lista | RECOMENDADO |
| D15 | **Reabrir uma decisão:** recusado ou aprovado só volta a `EM_AVALIACAO` por "Reabrir avaliação", com motivo obrigatório e auditado, por quem tem `afiliados.avaliar`. Um reenvio do formulário (histórico do lead, D6 da Fase 1) mostra um aviso na ficha, mas não reabre sozinho. Ver P5 | RECOMENDADO |
| D16 | **Branch:** `fase-2-afiliados`, criado a partir da `main` depois dos merges da Fase 1 e do plano 004; se os PRs ainda estiverem abertos, a partir da ponta do `ui-shadcn`, com rebase depois. Um commit por tarefa; push e PR só com autorização. Ver P7 | RECOMENDADO |

## Perguntas para o usuário (lote único, estilo /grill-me)

> **Respondidas em 06/12/2026:** o usuário aceitou as recomendações de P1 a P8. Onde uma decisão diz "RECOMENDADO, depende da Pn", leia DEFINIDO.

Marque uma opção por pergunta. A recomendada vem primeiro.

**P1. A decisão muda a etapa do lead no funil?**
- [ ] A. Não muda sozinha; a ficha sugere e a pessoa confirma (**RECOMENDADO**, D3).
- [ ] B. Aprovar move para a primeira etapa `GANHO` do funil e recusar para a primeira `PERDIDO`, com o mesmo motivo.
- [ ] C. Criar um funil próprio de afiliados com etapas fixas da avaliação.

**P2. Quem confirma a liberação no Sistema Comercial?**
- [ ] A. Só o CEO (capacidade nova `afiliados.liberar`) (**RECOMENDADO**, D5).
- [ ] B. CEO e gestor de afiliados.
- [ ] C. Um perfil novo "Admin do Sistema Comercial".

**P3. CPF e formalização (MEI/RPA) nesta fase?**
- [ ] A. Fora da Fase 2; plano próprio depois do texto jurídico (**RECOMENDADO**, D9).
- [ ] B. Dentro, como Tarefa extra: CPF só depois de `LIBERADO`, cifrado por campo, mascarado, com a chave fora do banco (exige autorização para o segredo da chave e o aceite LGPD).

**P4. Critérios e regra da nota iniciais.**
- [ ] A. Começar com exemplos EXEMPLO FICTÍCIO desligados; o gestor cadastra os reais na tela (**RECOMENDADO**).
- [ ] B. Você informa agora a lista de critérios e os pesos, e o seed já os traz (sem marca de exemplo).
- [ ] C. Nota obrigatória para decidir (bloqueia aprovar sem regra ativa).

**P5. Reabrir avaliação já decidida.**
- [ ] A. Só por "Reabrir avaliação", com motivo auditado; reenvio do formulário só avisa (**RECOMENDADO**, D15).
- [ ] B. Reenvio do formulário reabre sozinho uma avaliação recusada.
- [ ] C. Decisão é final; nunca reabre.

**P6. Atendente sem acesso a `/empresas` (ruling R4 do plano 004).**
- [ ] A. Manter: Empresas exige `painel.ver` (CEO e gestores) (**RECOMENDADO**).
- [ ] B. Liberar ao atendente, com as contagens recortadas pelas filas dele.

**P7. Base do branch da Fase 2.**
- [ ] A. Esperar os merges do PR #2 e do PR do `ui-shadcn` e criar a partir da `main` (**RECOMENDADO**).
- [ ] B. Começar já, empilhado sobre o `ui-shadcn`, e rebasear depois.

**P8. Aviso ao afiliado depois da decisão.**
- [ ] A. Manual: o atendente fala com a pessoa pelo canal que já usa; o CRM só registra a nota (**RECOMENDADO**; modelos de mensagem são [PENDENTE] e passam pela marca).
- [ ] B. Modelo de mensagem no CRM para copiar (sem envio), revisado pelo `guardiao-da-marca`.

## Global Constraints

- Docker local apenas (`crm-operacao-mosaico`: db, api 127.0.0.1:3333, worker, crm 127.0.0.1:5280). Sem servidor de preview, VPS ou deploy.
- Validação de tela no **BrowserOS neo**, nunca Playwright; 1280, 1440 e 390 px.
- Arquitetura Limpa: `dominio` não importa banco, HTTP nem provedores; o módulo `afiliados` fala com os outros só pelo `index.ts` deles ou por evento; o teste de arquitetura cobre o módulo novo; o `painel` lê só visões do schema `painel`.
- Dado pessoal (nome, contato, anotações da entrevista, observações, motivo de recusa) nunca em log, URL, evento, toast, auditoria técnica ou `VITE_*`. Não ler `.env`.
- Erros com `motivo` estável em todo `CONFLITO`, incluído em `MOTIVOS_ERRO`, com mensagem no catálogo do CRM (`todo_motivo_tem_mensagem` continua valendo).
- Migrations só aditivas (schema `afiliados` novo e a visão `painel.afiliados`).
- Não inventar dado: o que faltar vira `[PENDENTE]`; exemplos marcados `EXEMPLO FICTÍCIO`.
- Sem dependência nova. Se uma for necessária, justificar no `progress.md` antes.
- Um commit por tarefa no branch; push e PR só com autorização. Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Gate: `pnpm verificar` (lint, typecheck, test, build e `check:bundle`) verde, mais `pnpm audit --audit-level high` no fechamento.

## Review Focus

1. **Quem não avalia tenta avaliar** (atendente, gestor de parceiro ou id de lead trocado, inclusive um lead de outra jornada). Esperado: lead fora do alcance responde `NAO_ENCONTRADO` sem revelar que existe; perfil sem `afiliados.avaliar` recebe `SEM_PERMISSAO`; lead `EMPRESA` ou `COMPRADOR_PARCEIRO` nunca ganha avaliação. Testes na Tarefa A (`avaliacao_so_para_lead_afiliado`, `atendente_nao_avalia`, `lead_fora_do_alcance_responde_nao_encontrado`).
2. **Decisão dupla ou concorrente** (clique duplo, dois gestores decidindo ao mesmo tempo, liberar duas vezes). Esperado: uma só transição, a outra cai em `CONFLITO` com `AVALIACAO_JA_DECIDIDA` ou `LIBERACAO_JA_CONFIRMADA`; `AfiliadoAprovado` emitido uma vez. Testes nas Tarefas C e D (`decisao_concorrente_gera_um_evento`, `liberar_duas_vezes_da_conflito`).
3. **Regra ou critério mudam depois** (nova versão da nota, critério desativado). Esperado: notas e marcações antigas intactas e legíveis no histórico; avaliações novas usam a versão ativa. Testes nas Tarefas A e B (nomes do mestre).
4. **Dado pessoal vazando** por log, evento, toast, URL ou auditoria (anotações da entrevista, motivo de recusa, observação), e **CPF aparecendo** onde não deve. Esperado: logger espião sem esses textos; evento só com ids; nenhuma coluna `cpf` no schema enquanto a P3 for A. Testes nas Tarefas C e H (`entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento`, `nenhum_campo_cpf_na_fase_2`).
5. **Liberação fora de ordem ou sem dono** (liberar sem aprovação, aprovar sem frente, liberação por quem não é admin, adaptador tentando rede). Esperado: bloqueio com motivo; confirmação auditada com quem e quando; o adaptador manual não abre conexão. Testes na Tarefa D (nomes do mestre, mais `liberar_sem_aprovacao_falha`).

---

## Tarefa A — Módulo `afiliados`, avaliação e critérios (T2.1)

**Files:**
- Modify: `packages/database/prisma/schema.prisma` (schema `afiliados`: `Avaliacao`, `TransicaoAvaliacao`, `Criterio`, `MarcacaoCriterio`); Create: migration aditiva `packages/database/prisma/migrations/<data>_afiliados_avaliacao/`
- Create: `apps/api/src/modules/afiliados/{dominio,casos-de-uso,adaptadores,entrada}/`, `apps/api/src/modules/afiliados/index.ts`
  - `dominio/avaliacao.ts` (estados e transições da D2), `dominio/criterio.ts`
  - `casos-de-uso/criterios.ts` (`Criterios`), `casos-de-uso/avaliacao.ts` (`Avaliacao.abrir`, `Avaliacao.marcar`, `Avaliacao.obter`)
  - `adaptadores/repositorio-afiliados-prisma.ts`, `adaptadores/leitor-de-afiliado-por-atendimento.ts`, `adaptadores/seed-criterios.ts`
  - `entrada/rotas.ts` (`/api/crm/v1/afiliados/...`)
- Modify: `apps/api/src/modules/atendimento/index.ts` (exportar uma leitura pública do `LeadAfiliado` e do alcance, se ainda não existir; sem expor o repositório)
- Modify: `apps/api/src/composicao.ts` (ou o ponto de composição atual), `apps/api/src/server.ts`
- Create: `packages/contracts/src/afiliados.ts`; Modify: `packages/contracts/src/erros.ts` (motivos novos), `packages/contracts/src/index.ts`
- Modify: `apps/api/.dependency-cruiser.*` ou o teste de arquitetura, para incluir o módulo
- Test: `apps/api/test/afiliados/criterios.test.ts`, `apps/api/test/afiliados/avaliacao.test.ts`, `apps/api/test/afiliados/repositorio-afiliados.integracao.test.ts`

**Interfaces — Consumes:** `visibilidadeDe`/`acessoAoLead` e a ficha do lead (`atendimento`, interface pública); capacidades do `acesso`. **Produces:**
- `Criterios.listar({ incluirInativos }) -> Criterio[]`; `Criterios.salvar(ator, dados)`; `Criterios.desativar(ator, id)`.
- `Avaliacao.abrir(ator, leadId) -> AvaliacaoResumo` (idempotente: devolve a existente).
- `Avaliacao.marcar(leadId, criterioId, valor: "ATENDE" | "NAO_ATENDE" | "NAO_SE_APLICA", ator, observacao?)`.
- Rotas: `GET/POST/PUT /afiliados/criterios`, `POST /afiliados/criterios/:id/desativar`, `POST /afiliados/avaliacoes` (corpo `{ leadId }`), `GET /afiliados/avaliacoes/:leadId`, `PUT /afiliados/avaliacoes/:leadId/criterios/:criterioId`.
- Motivos: `AVALIACAO_SO_PARA_AFILIADO`, `CRITERIO_INATIVO`, `AVALIACAO_ENCERRADA`.

- [ ] Testes (nomes do mestre): `so_gestor_afiliados_ou_ceo_edita_criterios`, `critério_desativado_nao_aparece_em_nova_avaliacao_mas_fica_no_historico`.
- [ ] Testes (Review Focus 1): `avaliacao_so_para_lead_afiliado`, `atendente_nao_avalia`, `gestor_parceiro_nao_avalia`, `lead_fora_do_alcance_responde_nao_encontrado`.
- [ ] Também: `abrir_avaliacao_e_idempotente`, `seed_de_criterios_so_exemplo_ficticio_desligado`, `marcar_em_avaliacao_encerrada_falha`, `modulo_afiliados_respeita_dependencias` (teste de arquitetura).
- [ ] Integração (PostgreSQL `crm_teste`): avaliação única por lead (índice único), transições gravadas no histórico, critério inativo preservado nas marcações antigas.
- [ ] FALHA → implementar → PASSA → `revisor-seguranca` → registrar no `progress.md`.
- [ ] Commit `feat(afiliados): módulo, avaliação e critérios (plano 005, Tarefa A)`.

## Tarefa B — Nota automática explicável (T2.2)

**Files:**
- Modify: `schema.prisma` (`RegraNota`, `NotaAvaliacao` com `parcelas` em JSON validado); migration aditiva
- Create: `apps/api/src/modules/afiliados/dominio/nota.ts` (cálculo puro), `casos-de-uso/regras-nota.ts`, `casos-de-uso/nota.ts`
- Modify: `entrada/rotas.ts`, `packages/contracts/src/afiliados.ts`
- Test: `apps/api/test/afiliados/nota.test.ts`, `apps/api/test/afiliados/regras-nota.integracao.test.ts`

**Interfaces — Produces:**
- `Nota.calcular(lead: DadosAfiliadoParaNota, regra: RegraNota) -> { total: number; parcelas: { campo: string; valor: string; pontos: number }[]; versaoRegra: number }` (função pura, sem relógio nem banco).
- `RegrasNota.ativa() -> RegraNota | null`; `RegrasNota.publicarNovaVersao(ator, pesos, bonusMorno)` (imutável; a anterior fica `ativa = false`).
- `Avaliacao.recalcularNota(ator, leadId)` grava uma nota nova; as antigas ficam.
- Rotas: `GET /afiliados/regras-nota/ativa`, `GET /afiliados/regras-nota` (histórico), `POST /afiliados/regras-nota` (nova versão), `POST /afiliados/avaliacoes/:leadId/nota`.
- `DadosAfiliadoParaNota` traz só os campos fechados (`vendas`, `segmentos`, `pagamento`, `comoConheceu`) e se há `interesse`; **nunca** nome, contato, cidade ou indicação.

- [ ] Testes (nomes do mestre): `morno_soma_bonus_configurado`, `mudar_regra_nao_altera_notas_antigas`, `nota_decomposta_soma_total`.
- [ ] Também: `sem_regra_ativa_nota_fica_pendente`, `valor_fora_da_regra_vale_zero_e_aparece_na_parcela`, `regra_so_aceita_valores_do_contrato_do_formulario`, `nota_nao_usa_dado_pessoal`.
- [ ] FALHA → implementar → PASSA → registrar.
- [ ] Commit `feat(afiliados): nota explicável e regra versionada (plano 005, Tarefa B)`.

## Tarefa C — Entrevista, decisão e direcionamento (T2.3)

**Files:**
- Modify: `schema.prisma` (`Entrevista`, `Decisao`, `Direcionamento`); migration aditiva
- Create: `apps/api/src/modules/afiliados/casos-de-uso/{entrevista,decidir,reabrir}.ts`, `adaptadores/contas-parceiro-por-catalogo.ts`
- Modify: `apps/api/src/modules/catalogo/index.ts` (leitura pública de contas `PARCEIRO` ativas por ids, reaproveitando `buscarContasPorIds`)
- Modify: `apps/api/src/modules/notificacoes/` (consumidor de `AfiliadoAprovado`, canal `CRM`)
- Modify: `packages/kernel` ou o catálogo de eventos (evento `AfiliadoAprovado`), `packages/contracts/src/{afiliados,erros}.ts`
- Test: `apps/api/test/afiliados/decisao.test.ts`, `apps/api/test/afiliados/decisao.integracao.test.ts`, `apps/api/test/notificacoes/afiliado-aprovado.test.ts`

**Interfaces — Produces:**
- `Afiliados.registrarEntrevista(ator, leadId, { realizadaEm, anotacoes })`.
- `Afiliados.decidir(leadId, decisao: "APROVAR" | "RECUSAR" | "PEDIR_COMPLEMENTO", frentes: Id[], motivo?, ator)` — emite `AfiliadoAprovado` só em `APROVAR`, na mesma transação (outbox).
- `Afiliados.reabrir(ator, leadId, motivo)` (D15, conforme a P5).
- Rotas: `POST /afiliados/avaliacoes/:leadId/entrevistas`, `POST /afiliados/avaliacoes/:leadId/decisao`, `POST /afiliados/avaliacoes/:leadId/reabrir`.
- Motivos: `APROVAR_SEM_FRENTE`, `RECUSAR_SEM_MOTIVO`, `FRENTE_NAO_E_PARCEIRO`, `AVALIACAO_JA_DECIDIDA`.
- **Implementado (07/12/2026), além do previsto:** rota `POST /afiliados/avaliacoes/:leadId/retomar` (sai de `COMPLEMENTO_PEDIDO`); motivos `AVALIACAO_NAO_REABRE` e `AVALIACAO_SEM_COMPLEMENTO`; a reabertura é gravada como `Decisao` do tipo `REABRIR`; casos de uso `Entrevistas`, `Decisoes` e `Reaberturas`; "conta PARCEIRO ativa" = conta existente do tipo `PARCEIRO` (o catálogo não tem estado de conta).

- [ ] Testes (nomes do mestre): `aprovar_sem_frente_falha`, `recusar_sem_motivo_falha`, `aprovado_fica_aguardando_liberacao`.
- [ ] Testes (Review Focus 2 e 4): `decisao_concorrente_gera_um_evento` (integração, duas transações), `entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento` (logger espião e payload do outbox), `afiliado_aprovado_so_com_ids`.
- [ ] Também: `frente_precisa_ser_conta_parceiro_ativa`, `pedir_complemento_volta_para_em_avaliacao_depois`, `reabrir_exige_motivo_e_audita`, `aprovacao_avisa_ceo_e_gestores_de_afiliados`, `decisao_nao_move_etapa_do_funil` (enquanto a P1 for A).
- [ ] FALHA → implementar → PASSA → `revisor-seguranca` → registrar.
- [ ] Commit `feat(afiliados): entrevista, decisão e direcionamento (plano 005, Tarefa C)`.

## Tarefa D — Liberação manual no Sistema Comercial (T2.4)

**Files:**
- Create: `apps/api/src/modules/afiliados/dominio/sistema-comercial.ts` (porta), `adaptadores/sistema-comercial-manual.ts`, `casos-de-uso/liberacao.ts`
- Modify: `apps/api/src/modules/acesso/dominio/capacidades.ts` (`afiliados.liberar`, só CEO, conforme a P2), `packages/contracts/src/acesso.ts` se a lista de capacidades for exposta
- Modify: `schema.prisma` (`Liberacao { avaliacaoId, confirmadaPor, confirmadaEm, observacao? }`); migration aditiva
- Modify: auditoria (registro `AFILIADO_LIBERADO`, só ids)
- Test: `apps/api/test/afiliados/liberacao.test.ts`, `apps/api/test/afiliados/sistema-comercial-manual.test.ts`

**Interfaces — Produces:**
- Porta `SistemaComercial { liberarAfiliado(afiliado: { avaliacaoId: Id; leadId: Id; contaIds: Id[] }): Promise<{ registrado: true }> }`.
- `Afiliados.confirmarLiberacao(leadId, admin, observacao?)`.
- Rota: `POST /afiliados/avaliacoes/:leadId/liberacao`.
- Motivos: `LIBERAR_SEM_APROVACAO`, `LIBERACAO_JA_CONFIRMADA`.

- [ ] Testes (nomes do mestre): `so_admin_confirma`, `liberacao_auditada`, `nenhuma_chamada_externa_no_adaptador_manual` (espião de `fetch`, `http` e `net` sem nenhuma chamada).
- [ ] Testes (Review Focus 5 e 2): `liberar_sem_aprovacao_falha`, `liberar_duas_vezes_da_conflito`.
- [ ] Também: `matriz_de_capacidades_inclui_afiliados_liberar_so_no_ceo` (ajustar o teste da matriz existente).
- [ ] FALHA → implementar → PASSA → `revisor-seguranca` → registrar.
- [ ] Commit `feat(afiliados): liberação manual no Sistema Comercial (plano 005, Tarefa D)`.

## Tarefa E — Telas da avaliação: ficha do afiliado e configuração

**Files:**
- Create: `apps/crm/src/paginas/afiliados/bloco-avaliacao.tsx` (checklist, nota decomposta, entrevistas, decisão, liberação), `apps/crm/src/paginas/afiliados/decidir.tsx` (folha lateral), `apps/crm/src/api/afiliados.ts`
- Create: `apps/crm/src/paginas/configuracao/criterios.tsx`, `apps/crm/src/paginas/configuracao/regra-nota.tsx`
- Modify: `apps/crm/src/paginas/operacao/ficha-lead.tsx` (monta o bloco só para lead `AFILIADO` e quem tem `afiliados.avaliar`), `apps/crm/src/app/navegacao.ts` e `rotas.tsx` (itens de configuração, lazy), `apps/crm/src/erros/mensagens.ts` (motivos novos)
- Test: `apps/crm/test/avaliacao-afiliado.test.tsx`, `apps/crm/test/criterios.test.tsx`

**Interfaces — Consumes:** rotas das Tarefas A a D. **Produces:** `BlocoAvaliacao({ leadId })`; `useAvaliacao(leadId)`, `useDecidir`, `useConfirmarLiberacao` sobre `useExecutar` (o `useAcao` saiu no fechamento do plano 004) (um toast por ação, botão travado durante a requisição).

Layout: o bloco fica na coluna principal da ficha, acima da linha do tempo. Situação como `Badge` com rótulo e ícone (nunca só cor). Nota em tabela "campo · resposta · pontos" com o total e a versão da regra. Decisão em `Sheet`: rádio Aprovar/Recusar/Pedir complemento; Aprovar mostra as contas de parceiro em checkbox, com a sugestão pela frente e pelo "Quero indicar" destacada, sem pré-marcar; Recusar exige motivo. "Confirmar liberação" só aparece para quem tem `afiliados.liberar`, com `AlertDialog` explicando que o usuário precisa já existir no Sistema Comercial.

- [ ] Testes: `bloco_avaliacao_so_para_afiliado_e_quem_avalia`, `nota_mostra_parcelas_e_versao`, `sem_regra_mostra_pendente`, `aprovar_exige_ao_menos_uma_conta`, `sugestao_de_frente_nao_vem_marcada`, `recusar_exige_motivo_com_foco_no_campo`, `confirmar_liberacao_so_para_admin`, `clique_duplo_na_decisao_gera_uma_requisicao`, `toast_nao_contem_dado_pessoal`.
- [ ] FALHA → implementar → PASSA → `web-design-guidelines` → `guardiao-da-marca` → registrar.
- [ ] Commit `feat(crm): avaliação de afiliados na ficha e configuração (plano 005, Tarefa E)`.

## Tarefa F — Contatos › Afiliados e Empresas › "Aprovados para esta empresa"

**Files:**
- Modify (API): `packages/contracts/src/contatos.ts` (filtro opcional `situacaoAvaliacao` e `contaDirecionadaId`, só com `jornada = "AFILIADO"`), `apps/api/src/modules/atendimento/casos-de-uso/buscar-contatos.ts` (consome uma porta `SituacoesDeAvaliacao` implementada pelo `afiliados` via `index.ts`, sem ler o schema dele)
- Modify (CRM): `apps/crm/src/paginas/relacionamento/contatos.tsx` (filtro facetado "Situação da avaliação" e coluna de situação na aba Afiliados), `apps/crm/src/paginas/relacionamento/empresa-detalhe.tsx` (bloco "Aprovados para esta empresa" com a lista)
- Test: `apps/api/test/contatos.test.ts` (ampliar), `apps/api/test/afiliados/situacoes.integracao.test.ts`, `apps/crm/test/contatos.test.tsx`, `apps/crm/test/empresas.test.tsx` (ampliar)

**Interfaces — Produces:** item de contato da aba Afiliados com `situacaoAvaliacao: "SEM_AVALIACAO" | "EM_AVALIACAO" | "COMPLEMENTO_PEDIDO" | "APROVADO_AGUARDANDO_LIBERACAO" | "LIBERADO" | "RECUSADO"`. Lista de aprovados por empresa = `POST /atendimento/contatos/busca` com `jornada: "AFILIADO"` e `contaDirecionadaId` (corpo, nunca URL).

- [ ] Testes (API): `filtro_situacao_so_na_jornada_afiliado`, `aprovados_por_empresa_so_os_direcionados_a_conta`, `gestor_parceiro_nao_ve_aprovados` (D10 do plano 004 continua), `situacao_vem_pela_porta_e_nao_pelo_schema` (teste de arquitetura).
- [ ] Testes (CRM): `filtro_situacao_fica_na_url`, `aprovados_lista_aguardando_e_liberados`, `aprovados_vazio_explica_quando_aparecem` (substitui o texto "chega com a Fase 2"), `compradores_nao_recebem_afiliados`.
- [ ] FALHA → implementar → PASSA → `revisor-seguranca` e `guardiao-da-marca` → registrar.
- [ ] Commit `feat: situação da avaliação em Contatos e aprovados por empresa (plano 005, Tarefa F)`.

## Tarefa G — Painel de afiliados (T2.5)

**Files:**
- Create: migration com a visão `painel.afiliados` (agregados por período, conta direcionada e sinal morno; sem nome, contato ou texto livre)
- Create: `apps/api/src/modules/painel/casos-de-uso/afiliados.ts`, `adaptadores/leitor-afiliados-prisma.ts`; rota `GET /api/crm/v1/painel/afiliados` (CEO e gestor de afiliados)
- Modify: `packages/contracts/src/painel.ts`, `apps/crm/src/paginas/painel/painel.tsx` (seção Afiliados), `docs/13-painel-e-kpis.md` (definições e fontes)
- Test: `apps/api/test/painel/afiliados.test.ts`, `apps/api/test/painel/afiliados.integracao.test.ts`, `apps/crm/test/painel.test.tsx` (ampliar)

**Interfaces — Produces:** `PainelAfiliados = { periodo, cadastros, emAvaliacao, aprovados, recusados, liberados, tempoMedioAvaliacaoHoras: number | null, mornos, frios, definicoes: Record<string, { definicao, fonte }> }`.

Definições (RECOMENDADO, confirmar com o usuário no fechamento): **cadastros** = leads `AFILIADO` recebidos no período; **tempo de avaliação** = do recebimento do lead até a primeira decisão `APROVAR` ou `RECUSAR` (em horas corridas, não úteis); **morno** = lead com o sinal `interesse` gravado; **frio** = sem o sinal.

- [ ] Testes (nomes do mestre, dados fixos): `tempo_de_avaliacao_do_recebimento_a_decisao`, `mornos_contados_pelo_sinal_interesse`.
- [ ] Também: `painel_afiliados_so_ceo_e_gestor_afiliados`, `visao_afiliados_sem_dado_pessoal` (colunas exatas), `kpi_tem_definicao`, `afiliados_nunca_somados_com_outras_jornadas`.
- [ ] FALHA → implementar → PASSA → BrowserOS neo → `guardiao-da-marca` → registrar.
- [ ] Commit `feat: painel de afiliados (plano 005, Tarefa G)`.

## Tarefa H — Fechamento

- [x] BrowserOS neo (1280, 1440 e 390 px, CEO logado, dados EXEMPLO FICTÍCIO): roteiro da fase (feito em 07/12/2026; **console não verificado**, foco após Escape e WebSocket sem recarregar ficaram de fora: ver `docs/relatorios/fase-2.md` §6) — enviar um afiliado de teste pela porta pública (`curl`, chave e anti-robô de teste) → abrir a ficha → marcar critérios → ver a nota decomposta → registrar entrevista → aprovar com uma conta → ver o aviso no sino (ao recarregar, se o WebSocket seguir bloqueado) → ver o afiliado em Empresas › Afiliados › "Aprovados para esta empresa" → confirmar a liberação → ver o Painel de afiliados. Também: recusar sem motivo (alerta), aprovar sem conta (alerta), clique duplo, console limpo, nenhuma URL com dado pessoal. Capturas fora do git.
- [x] Teste `nenhum_campo_cpf_na_fase_2` (varre o `schema.prisma` e os contratos) enquanto a P3 for A.
- [x] `pnpm verificar`, `pnpm audit --audit-level high`, revisão final do branch (Opus, com as lentes de segurança e de marca; o subagente `revisor-seguranca` não rodou, ver `docs/pendencias.md` §13) e uma rodada de correções.
- [x] Docs: `progress.md` (implementado, validado e **não validado**), `AGENTS.md` (estado), `docs/03` (módulo `afiliados`), `docs/09` (rotas novas e capacidade), `docs/13` (KPIs), `docs/pendencias.md`, e `docs/relatorios/fase-2.md`.
- [x] Push e PR para a `main` só com autorização. (PR #4, 07/12/2026, autorizado pelo usuário.)

## Mudança durante a execução (07/12/2026)

Registro dos rulings que mudaram o plano ou o que foi feito diferente do escrito. Cada um tem o porquê e o custo se estiver errado. Fonte: `.superpowers/sdd/plan-005-fase-2-afiliados/progress.md` e os relatórios das tarefas.

**Tarefa G (painel)**
- **`semAvaliacao` extra no contrato do painel.** Porque, sem ele, a soma dos estados não fecha com os cadastros. Campo aditivo, documentado em `docs/13`. Custo se errado: remover o campo depois, sem migration.
- **Conta direcionada fora da visão `painel.afiliados`.** A visão do plano não tem recorte por conta, e o recorte por empresa já existe em "Aprovados para esta empresa" (Tarefa F). Coluna sem consumidor seria YAGNI. Custo se errado: migration aditiva e campo novo depois.

**Tarefa F (Contatos e Empresas)**
- **Escala de "Sem avaliação".** A restrição de ids não vai mais como lista de parâmetros na tabela de leads (o PostgreSQL recusava 70 mil ids). A leitura da situação segue por lista de ids na tabela de avaliações, com teste de 70 mil ids. A projeção da situação alimentada por evento ficou como pendência (`docs/pendencias.md` §13). Custo se errado: a lista de ids cresce com a base de avaliações até a projeção existir.

**Tarefa C (decisão)**
- **Validação de entrada antes da trava.** Rejeitado o pedido de revisão: entrada inválida responde erro de entrada antes de qualquer estado; decisões válidas concorrentes caem em `AVALIACAO_JA_DECIDIDA` sob `FOR UPDATE`, provado por teste de integração. Custo se errado: só o motivo de um pedido já inválido.
- **Portão de carga.** Três testes do CRM estouravam o tempo sob concorrência padrão (flake de carga). Mantido o plano; o ajuste veio depois, com `asyncUtilTimeout` global (Tarefa E) e `testTimeout` de 15 s (rodada de correções, M7). Custo se errado: falhas reais lentas demoram mais a aparecer.

**Tarefa D (liberação)**
- **Porta `SistemaComercial` dentro da transação.** Mantido o código, porque o adaptador manual é inerte. Condição para a T7.4: confirmar, gravar o outbox e chamar o Sistema Comercial depois do commit, com retentativa. Registrado na porta, em `docs/pendencias.md` §13 e em `docs/03`. Custo se errado: a rede segurar a trava `FOR UPDATE` durante a chamada, quando a T7.4 trocar o adaptador.
- **Nome da auditoria `AFILIADO_LIBERADO` em caixa alta.** Mantido o literal do brief, apesar de as outras ações do módulo usarem snake_case. Custo se errado: renomear a ação, com efeito só em relatórios.

**Tarefa E (tela)**
- **Checkbox marcado em laranja.** Mantido: é o componente compartilhado do design system desde o plano 004, e o estado selecionado é ação. Custo se errado: trocar o token depois, num componente só.

**Tarefa B (nota)**
- **Recalcular sem regra devolve `CONFLITO`.** Abrir e obter continuam sem erro (a nota fica pendente); recalcular é ação explícita, e o motivo `NOTA_SEM_REGRA_ATIVA` é a resposta honesta. Custo se errado: a UI trata o motivo.
- **Ordem das notas pela sequência do banco.** Substitui a ordem por `calculadaEm + 1 ms`, que dependia do relógio e não resolvia duas gravações concorrentes. Custo se errado: nenhum, a coluna `sequencia` é aditiva.

**Tarefa A (avaliação)**
- **Remarcação sobrescreve a marcação.** Aceito: a exigência é preservar marcações de critério desativado, não o histórico de cada remarcação; a trilha de transição cobre o resto. Custo se errado: tabela de histórico de marcação, aditiva.
- **Processo (fase vermelha).** A revisão do `revisor-seguranca` por tarefa foi substituída por um revisor único com lente de segurança (pré-voo). A fase vermelha não era recuperável depois da implementação; os testes ficam como regressão. Custo se errado: menos confiança nos testes, compensada pela revisão final.
- **Delegação bloqueada.** Uma tentativa de delegar a Tarefa A a um subagente foi bloqueada pelo classificador de ações; a tarefa foi feita diretamente no branch. A 1ª tentativa da Tarefa F foi interrompida pelo mesmo classificador, e uma nova execução continuou do working tree. Custo se errado: retrabalho parcial, já conferido.

**Pré-voo**
- **Trailer dos commits.** Os commits de implementação levam o modelo real: Haiku nas Tarefas A, B, D, E, F, G e H; Opus na Tarefa C. Os dois commits de documentação anteriores (`d195fd5` e `9e26231`) ainda levam Sonnet, porque foram feitos antes da regra. Custo se errado: só o texto de autoria do commit.
- **Modelo.** Haiku alto na implementação e na revisão por tarefa (DEFINIDO pelo usuário em 06/12). Opus na revisão final e nas tarefas de julgamento, por liberação do usuário. Custo: revisões por tarefa menos profundas, compensadas pela revisão final.
- **Revisores e guardião.** Um revisor único por tarefa (spec, qualidade e segurança no mesmo brief). O `guardiao-da-marca` estava previsto para E a G, agrupado, e **não rodou** como subagente; fica como pendência (`docs/pendencias.md` §13). Custo se errado: menos olhares separados de marca.
- **Caminhos aproximados.** Os caminhos do plano para o ponto de composição e para o teste de dependências foram trocados pelos reais; o teste de arquitetura do módulo é `modulo_afiliados_respeita_dependencias`. Custo: nenhum.
- **Perguntas P1 a P8.** Aceitas como recomendadas (resposta do usuário em 06/12). Custo se errado: cada decisão tem custo próprio, listado nas perguntas.
- **Correções triviais.** Feitas pelo controlador, com conferência pontual, sem nova rodada de revisão.

**Tarefa H (fechamento)**
- **Divisão da tarefa.** A Tarefa H virou H1 (teste estático de CPF, com implementador), H2 (roteiro no BrowserOS, pelo controlador, porque exige o navegador e o login), H3 (portão e audit), revisão final e H4 (documentação). Custo: nenhum.
- **Sessão nova para a tarefa grande.** Definido pelo usuário em 07/12: a Tarefa H começou em sessão nova, com o brief gerado do plano.
- **Minors novos da revisão final.** Adiados, sem segunda rodada de correções (regra da skill). Os itens estão em `docs/pendencias.md` §13, com a triagem completa em `final-review.md`. Custo: textos e testes de borda.

## Validação (resumo)

| O quê | Como |
| --- | --- |
| Testes | `pnpm verificar` (integração no `crm_teste` do `db` do Compose) |
| Arquitetura | Teste de arquitetura com o módulo `afiliados`; `painel` só lê visões |
| Segurança | `revisor-seguranca` em A, C, D, F e no fechamento; testes de log e evento |
| Navegador | BrowserOS neo em `http://127.0.0.1:5280`, 1280/1440/390 px, roteiro da Tarefa H |
| Marca | `guardiao-da-marca` em E, F e G; checklist de 30 segundos da governança |

## Riscos e reversão

| Risco | Mitigação |
| --- | --- |
| Critérios e pesos reais não chegarem a tempo | Telas e regra funcionam com EXEMPLO FICTÍCIO desligado; a nota mostra [PENDENTE]; a decisão não depende da nota (D8) |
| Acoplamento entre `afiliados` e `atendimento` (ler tabelas do outro) | Portas e `index.ts`; teste de arquitetura; `situacao_vem_pela_porta_e_nao_pelo_schema` |
| Decisão concorrente gerar dois eventos ou estado inconsistente | Transição com trava da linha (`SELECT … FOR UPDATE`) ou versão otimista; teste de integração com duas transações |
| Anotações da entrevista e motivos vazarem (log, evento, toast) | Logger espião, evento só com ids, mensagens só do catálogo; Review Focus 4 |
| Liberação confirmada sem o usuário existir no Sistema Comercial | `AlertDialog` explica o passo manual; a confirmação registra quem e quando; a automação fica para a T7.4 |
| Divergência entre avaliação e etapa do funil (D3) | Sugestão visível na ficha; Painel de afiliados lê a avaliação, não a etapa; revisar com a P1 |
| Fase 1 e plano 004 ainda sem merge | P7: esperar os merges ou empilhar e rebasear; nenhuma migration da Fase 2 altera tabelas antigas |
| WebSocket ainda bloqueado no BrowserOS neo | Aviso conferido ao recarregar; o "não validado" fica registrado |

**Reversão:** tudo no branch `fase-2-afiliados`. As migrations são aditivas (schema `afiliados`, visão `painel.afiliados` e a capacidade nova no código); descartar o branch e, só com autorização, recriar o banco de desenvolvimento volta ao estado do plano 004. Nenhuma ação externa é feita nesta fase.

## Pedido original

> "Assim que finalizar essa alteração, prossiga para a Fase 2, criando um relatório da Fase 1 e mostrando a nova interface já ligando com os próximos passos da Fase 2." (pedido do plano 004, 06/12/2026). Tarefa I, parte 2: gerar este plano partindo da Fase 2 do plano mestre, do spec e das telas do plano 004, para aprovação, sem implementar.
