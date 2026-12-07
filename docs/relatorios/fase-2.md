# Relatório da Fase 2 — Afiliados de ponta a ponta

Escrito em 07/12/2026 (plano 005, Tarefa H, item Docs). Status: **rascunho para leitura do responsável**. Nada foi publicado: sem push, sem PR, sem deploy. Nenhum dado real de pessoa foi usado; os leads de teste são **EXEMPLO FICTÍCIO**.

Etiquetas (ver `../../../docs/GOVERNANCA.md`): **OFICIAL**, **DEFINIDO** (decisão expressa do usuário), **RECOMENDADO** (proposta do agente), **PENDENTE** (depende de confirmação), **EXEMPLO FICTÍCIO**. Estados de implementação: **implementado**, **validado**, **planejado**.

Fontes:
- `progress.md` (entradas de 06 e 07/12/2026, Fase 2, Tarefas A a H);
- `plans/plan-005-fase-2-afiliados.md` (decisões D1 a D16, perguntas P1 a P8 aceitas como recomendado, seção "Mudança durante a execução");
- `docs/spec.md` §6.5, §6.10 e §6.11;
- ledger e relatórios em `.superpowers/sdd/plan-005-fase-2-afiliados/` (`progress.md`, `task-*-report.md`, `final-review.md`, `final-fix-report.md`);
- `git log 3115313..fase-2-afiliados` (18 commits do branch até a rodada de correções).

---

## 1. Resumo em cinco linhas

1. A Fase 2 está **implementada** no branch `fase-2-afiliados`, a partir da `main` 3115313. Um cadastro da Renda Mosaico é avaliado no CRM (critérios, nota explicável, entrevista), recebe uma decisão (aprovar com empresas, recusar com motivo ou pedir complemento) e, quando aprovado, é marcado como liberado no Sistema Comercial pelo CEO. O painel de afiliados mostra os números.
2. A revisão final (Opus, com as lentes de segurança e de marca) não achou nenhum Critical e achou 2 Important e 9 Minor. Os 2 Important e 8 dos 9 Minor foram corrigidos na rodada única (commits `5c58fbd`, `44895ed`, `874eb7d`), e a re-revisão escopada confirmou.
3. **Validado:** testes automáticos (`pnpm verificar --force`, 21 de 21 tarefas, verde no último portão), `pnpm audit --audit-level high` sem alerta alto, e o roteiro no BrowserOS neo em 1280, 1440 e 390 px com o CEO logado e dados EXEMPLO FICTÍCIO.
4. **Não validado:** aviso em tempo real sem recarregar a página, perfis sem login de teste (gestor de afiliados, atendente, gestor de parceiro), console do navegador, foco após Escape, badge "Frente do lead". A lista completa está na seção 6.
5. **Falta:** o merge do PR #4 (aberto em 07/12/2026 com autorização do usuário); a integração com o Sistema Comercial (T7.4); CPF e formalização (plano próprio); critérios e pesos reais da nota (**PENDENTE**).

---

## 2. O que a Fase 2 entregou

Estado: **implementado** nas Tarefas A a H. Commits do branch, em ordem.

| Tarefa | O que existe | Commits |
| --- | --- | --- |
| A. Módulo, avaliação e critérios (T2.1) | Módulo `afiliados` com schema próprio; avaliação por lead com estado e histórico de transições (D2); critérios com marcação `ATENDE`, `NAO_ATENDE`, `NAO_SE_APLICA`; desativar sem apagar; seed de critérios EXEMPLO FICTÍCIO desligados | `0ed8a5f`, correção `fa4871c` |
| B. Nota explicável e regra versionada (T2.2) | `RegraNota` por versão; nota decomposta por resposta do formulário e bônus "morno"; nota gravada com a versão e auditada (`nota_calculada`); sem regra ativa, a ficha mostra "[PENDENTE] — regra não configurada" | `79b3c93`, correção `f24f071` |
| C. Entrevista, decisão e direcionamento (T2.3) | Entrevista com data e anotações (até 4.000 caracteres); decisão APROVAR (com contas de parceiro), RECUSAR (com motivo) e PEDIR_COMPLEMENTO; reabertura com motivo; retomada; `AfiliadoAprovado` pelo outbox, só com ids | `fdeb343` (Opus) |
| D. Liberação manual (T2.4) | Capacidade `afiliados.liberar` (só CEO); confirmação grava quem, quando e observação opcional; porta `SistemaComercial` com adaptador manual que não abre rede | `3cd0ec9` |
| E. Telas: ficha e configuração | Bloco Avaliação na ficha de `AFILIADO`; folha de decisão; `AlertDialog` de liberação; Configuração › Critérios e Regra da nota | `8889e17`, correção `51cb145` |
| F. Contatos e Empresas | Filtro "Situação da avaliação" em Contatos › Afiliados (na URL); "Aprovados para esta empresa" em Empresas › Afiliados | `f3f2b3c`, correção `c786312` |
| G. Painel de afiliados (T2.5) | Seção Afiliados no Painel (`GET /painel/afiliados`), lendo só a visão `painel.afiliados`; cada KPI com definição e fonte | `1a4a8d3` |
| H1. Teste estático sem CPF | `nenhum_campo_cpf_na_fase_2` varre o schema e os contratos | `1dd2b9b`, correções `553e73e` |
| H. Revisão final e rodada de correções | Revisão Opus (Critical 0, Important 2, Minor 9); correções I1, I2, M1 a M8 | `5c58fbd`, `44895ed`, `874eb7d` |
| H. Documentação | `progress.md`, `AGENTS.md`, `docs/03`, `docs/09`, `docs/13`, `docs/pendencias.md`, este relatório | commit `docs: fechamento da Fase 2 (plano 005, Tarefa H)` |

**Entregas por regra de produto:**

- **Jornadas separadas.** A avaliação existe só para lead `AFILIADO`. Aprovado não vira comprador nem empresa. A seção Afiliados do painel tem rótulo próprio e nunca soma com EMPRESA ou COMPRADOR_PARCEIRO.
- **Decisão não move o funil (D3).** A decisão não muda a etapa. A ficha sugere "mover para uma etapa Ganho (aprovado) ou Perdido (recusado)", e o atendente ou gestor confirma pelo fluxo que já existe. Nada é movido automaticamente.
- **Nota é apoio (D8).** Nenhuma decisão automática por nota ou checklist.
- **Liberação manual (D13).** Nenhuma chamada externa. O CRM registra que a liberação foi confirmada; a criação no Sistema Comercial é feita por fora.
- **Nada de disparo em massa.** Os avisos são internos (canal `CRM`): CEO e gestores de afiliados ao aprovar. Nada sai por e-mail ou WhatsApp.
- **Sem CPF.** Nenhum campo de CPF no schema nem nos contratos.

---

## 3. Como foi validado

### Testes automáticos

| Momento | Resultado |
| --- | --- |
| Portão após as correções (`pnpm verificar --force`, commit `874eb7d`) | 21 de 21 tarefas verdes (lint, typecheck, test, build, `check:bundle`). API 581 testes, CRM 151, UI 30, contratos 18, kernel 7 |
| `pnpm audit --audit-level high` (H3, sobre `553e73e`) | Sem alerta alto; 1 moderada, a mesma que já existia na Fase 1 |

Testes que pedem atenção pelo nome (todos no plano, todos presentes):

- **Autorização:** `so_gestor_afiliados_ou_ceo_edita_criterios`, `avaliacao_so_para_lead_afiliado`, `atendente_nao_avalia`, `lead_fora_do_alcance_responde_nao_encontrado`, `so_admin_confirma`, `painel_afiliados_so_ceo_e_gestor_afiliados`.
- **Concorrência (duas transações reais no PostgreSQL de teste):** `decisao_concorrente_gera_um_evento`, `aprovar_e_recusar_ao_mesmo_tempo_da_uma_so_decisao`, `liberar_duas_vezes_da_conflito`. Na Tarefa C, sem a trava `FOR UPDATE`, o teste falhou 3 de 3 vezes.
- **Dado pessoal:** `entrevista_e_motivo_nao_vao_ao_log_nem_ao_evento`, `afiliado_aprovado_so_com_ids`, `nota_nao_usa_dado_pessoal`, `visao_afiliados_sem_dado_pessoal`, `nenhum_campo_cpf_na_fase_2`.
- **Liberação sem chamada externa:** `nenhuma_chamada_externa_no_adaptador_manual` (espiona `fetch`, `http`, `https` e `net`).
- **Painel:** `tempo_de_avaliacao_do_recebimento_a_decisao`, `mornos_contados_pelo_sinal_interesse`, `afiliados_nunca_somados_com_outras_jornadas`.
- **Arquitetura:** `modulo_afiliados_respeita_dependencias`, `situacao_vem_pela_porta_e_nao_pelo_schema`.

Um ajuste durante o portão: na Tarefa H, o portão em `553e73e` ficou vermelho por três testes do CRM com timeout de 5 s sob carga. O `asyncUtilTimeout` (5 s) empatava com o `testTimeout` do vitest (5 s). A correção M7 subiu o `testTimeout` para 15 s. A causa de fundo não foi investigada além disso.

### Roteiro no BrowserOS neo (H2)

Roteiro feito com o CEO logado, em 1280, 1440 e 390 px, com dados **EXEMPLO FICTÍCIO**. Validado:

- **Porta pública:** envio de teste pela porta pública (`curl`, 201); dedupe por telefone visto.
- **Avaliação:** ficha abre a avaliação; critérios marcados; nota decomposta; recalcular com nova versão.
- **Entrevista e complemento:** entrevista com nome de quem entrevistou (após a correção M2); pedir complemento e retomar.
- **Decisões e alertas:** recusar e reabrir com motivo (motivo vazio mostra alerta); aprovar sem conta mostra alerta; recusar sem motivo mostra alerta.
- **Clique duplo:** uma decisão, um evento (só ids), uma liberação.
- **Sino:** aviso ao recarregar a página.
- **Empresas:** "Aprovados para esta empresa" lista o aprovado direcionado à conta; liberação confirmada pelo CEO com o nome de quem liberou.
- **Contatos:** filtro de situação na URL, que persiste ao recarregar.
- **Configuração:** Critérios e Regra da nota.
- **Painel de afiliados:** os estados somam os cadastros.
- **Responsividade:** 1440 e 390 px sem rolagem horizontal da página em seis telas, incluindo a folha de decisão e o bloco em 390 px.
- **Acessibilidade e erros:** Tab com foco visível; contraste mínimo de 5,2:1 medido; erro concorrente na folha de decisão; toast de erro com a mensagem do catálogo (sem texto cru do servidor).
- **Logs e URLs:** logs sem dado pessoal; URLs só com ids.

Confirmado depois das correções: I1 (critérios desativados saem do bloco), I2 (sugestão de movimento no funil), M2 e M3 (quem entrevistou e quem liberou), M6 (total de aprovados).

### Revisões

- **Por tarefa:** revisão de um revisor único (modelo Haiku) em cada tarefa, com lente de spec, qualidade e segurança. Os achados foram corrigidos na tarefa ou registrados como Minor.
- **Final do branch:** revisão Opus com as lentes de `revisor-seguranca` e `guardiao-da-marca`. Critical 0, Important 2, Minor 9. Rodada de correções em três commits, e re-revisão escopada com I1, I2 e M1 a M8 confirmados. Os Minors novos foram adiados (seção 6 e `docs/pendencias.md` §13).

---

## 4. Decisões que mudaram durante a execução

Lista completa, com o porquê e o custo se errado, está em `plans/plan-005-fase-2-afiliados.md`, seção "Mudança durante a execução (07/12/2026)". Resumo:

- **Revisão formal sem subagente.** O `revisor-seguranca` e o `guardiao-da-marca` não rodaram como subagentes em várias tarefas (ver seção 6). A revisão final usou as duas lentes.
- **`semAvaliacao` no contrato do painel.** Campo extra (Tarefa G), sem o qual a soma dos estados não fecha com os cadastros.
- **Sem recorte por conta direcionada na visão `painel.afiliados`.** O recorte por empresa já existe em "Aprovados para esta empresa" (Tarefa F).
- **Escala da situação em Contatos.** A restrição de "Sem avaliação" deixou de ir como lista de parâmetros na tabela de leads, porque o PostgreSQL recusava 70 mil ids. A leitura da situação segue por lista de ids na tabela de avaliações, testada com 70 mil ids sintéticos. A projeção da situação alimentada por evento fica como pendência (`docs/pendencias.md` §13).
- **Trailer dos commits.** Os commits de implementação levam o modelo que os produziu (Haiku, exceto a Tarefa C, feita com Opus). Dois commits de documentação anteriores (`d195fd5` e `9e26231`) levam Sonnet, como estavam no plano.
- **Observação da liberação fora da API.** A resposta traz só quem confirmou e quando.
- **Reabertura gravada como decisão.** Guarda o motivo sem uma quarta tabela.
- **Trava na avaliação em todas as escritas de decisão.** Inclusive a marcação de critério (correção M4).

---

## 5. Riscos e limites conhecidos

| Risco | Situação | Mitigação |
| --- | --- | --- |
| Regra da nota e critérios reais | **PENDENTE.** Sem regra ativa, a nota fica "[PENDENTE] — regra não configurada". Os critérios do seed são EXEMPLO FICTÍCIO desligados | Gestor cadastra os critérios reais e publica a regra; a decisão não depende da nota (D8) |
| Chamada ao Sistema Comercial dentro da transação | A porta `SistemaComercial` roda com a avaliação travada. Com o adaptador manual, não há rede, então o risco é só de desenho | Condição para a T7.4: confirmar, gravar o outbox e chamar o Sistema Comercial depois do commit, com retentativa; direcionamento vazio falha fechado (comentário na porta e `docs/pendencias.md` §13) |
| Situação em Contatos com a base crescendo | Leitura por lista de ids na tabela de avaliações; testada com 70 mil ids sintéticos | Projeção da situação alimentada por evento (pendência) |
| Revisão formal de segurança | O subagente `revisor-seguranca` não rodou | Rodar antes do merge |
| Ambiente de desenvolvimento | O Docker perdeu a saída HTTPS por ~50 min (~07:24 a ~08:15 de 07/12/2026); a API respondeu 503 porque não alcançava o Clerk. `docker compose restart api` não resolveu. A causa e a ação que devolveram a rede não estão registradas | Diagnóstico antes de validar (pendência em `docs/pendencias.md` §13) |

---

## 6. O que NÃO foi validado

- **Console do navegador.** A ferramenta de navegador não expôs o console nesta sessão.
- **Foco após Escape.** O overlay do agente interfere no teste de foco ao fechar a folha.
- **Badge "Frente do lead".** As contas do ambiente de desenvolvimento não têm `codigoFrente`, então o badge não apareceu.
- **Aviso em tempo real sem recarregar.** O BrowserOS neo não abre WebSocket para `127.0.0.1` (o mesmo limite da Fase 1). O aviso aparece ao recarregar.
- **Perfis sem login de teste.** Gestor de afiliados, atendente e gestor de parceiro foram cobertos só por testes automáticos. O CEO foi o único perfil no navegador.
- **Aviso de reenvio dedicado.** O formulário reenviado aparece na linha do tempo, sem aviso próprio no bloco Avaliação (D15 foi tratado como coberto pela linha do tempo da Fase 1).
- **Toque real e alvo de 44 px.** A emulação não ativa `pointer-coarse`. O botão Confirmar tem 36 px de altura (padrão do design system).
- **Revisões formais de segurança e de marca.** Ver seção 3.
- **Tela em 390 px.** A tabela da Nota corta a coluna Pontos e rola dentro da própria tabela.

Todos estão registrados em `docs/pendencias.md` §13, com o item que falta para validar cada um.

---

## 7. Pendências e decisões em aberto

### Decisões do usuário

| Etiqueta | Item | Situação no código | Origem |
| --- | --- | --- | --- |
| PENDENTE | **Autorizar o push e o PR** do branch `fase-2-afiliados` para a `main` | Branch local; nada enviado | Plano 005, Tarefa H |
| PENDENTE | **Situação da avaliação visível ao atendente** em Contatos › Afiliados (o badge e o filtro aparecem para quem não tem `afiliados.avaliar`) | Implementado assim, por D14 e P8-A. Se não for o desejado, a coluna e o filtro passam a depender da capacidade | Revisão final, "deixado de fora do julgamento" |
| PENDENTE | **Paginação de "Aprovados para esta empresa"** (hoje, só a 1ª página de 20, com aviso de total) | Mostra "Mostrando n de total aprovados" | Revisão final (M6) |

### Dados de negócio (não inventar)

- **Critérios e pesos reais da nota** e o bônus "Quero indicar": **PENDENTE**. Bloqueia a nota real.
- **Texto jurídico e formalização do afiliado (CPF, MEI/RPA):** **PENDENTE (jurídico)**. Fora desta fase (D9).
- **Contrato de integração com o Sistema Comercial Mosaico:** **PENDENTE**. A liberação segue manual até a T7.4.
- **Modelos de mensagem ao afiliado:** **PENDENTE**. Contato segue manual, pelo atendente.

### Dívida técnica

Lista completa em `docs/pendencias.md` §13. Os pontos que pesam antes da homologação: a porta `SistemaComercial` dentro da transação (condição da T7.4); a projeção da situação da avaliação por evento; a paginação dos aprovados; a trava de `proximaOrdem`.

---

## 8. Próximos passos

1. **Revisão formal:** rodar `revisor-seguranca` e `guardiao-da-marca` no branch, com a lista desta fase (dados pessoais, autorização, liberação, marca do bloco e da folha de decisão).
2. **Validação pendente:** rodar a seção 6 no navegador, com logins de teste dos perfis e um host que aceite WebSocket.
3. **Merge:** PR #4 aberto em 07/12/2026 (autorizado pelo usuário); o merge é do usuário.
4. **T7.4 (liberação automática):** outro plano. Confirmar a liberação, gravar o outbox e chamar o Sistema Comercial depois do commit.
5. **CPF e formalização:** plano próprio, com o texto jurídico aprovado. Não entra antes disso.
6. **Fase 3 (portal dos parceiros):** reaproveitar as visões filtradas pela conta, como previsto no plano mestre.

---

## 9. Ligação com a Fase 1

A Fase 2 usou as telas e as visões da Fase 1 sem mudar o que já existia:

| Peça da Fase 1 | Como a Fase 2 usou |
| --- | --- |
| Ficha do lead | Ganhou o bloco Avaliação para `AFILIADO` (critérios, nota, entrevista, decisão, liberação) |
| Contatos › Afiliados | Ganhou o filtro "Situação da avaliação", na URL e sem dado pessoal |
| Empresas › Afiliados | "Aprovados para esta empresa" saiu do estado vazio e lista os direcionados à conta |
| Painel | Ganhou a seção Afiliados, sem somar com outras jornadas |
| Configuração | Ganhou Critérios de avaliação e Regra da nota |
| Avisos | Ganhou o tipo `AFILIADO_APROVADO` no sino |

Migrations só aditivas em relação à `main`: o schema `afiliados` novo, a visão `painel.afiliados` e o tipo de aviso novo. Nenhuma tabela da Fase 1 foi alterada de forma destrutiva.
