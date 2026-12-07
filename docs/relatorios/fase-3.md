# Relatório da Fase 3 — Portal do parceiro

Escrito em 07/12/2026 (plano 006, Tarefa H, item Docs). Status: **rascunho para leitura do responsável**. Nada foi publicado: sem push, sem PR, sem deploy, sem envio pelo Resend e sem DNS. Os dados usados nos testes e na validação são **EXEMPLO FICTÍCIO**; nenhum dado real de pessoa entrou no portal.

Etiquetas (ver `../../../docs/GOVERNANCA.md`): **OFICIAL**, **DEFINIDO** (decisão expressa do usuário), **RECOMENDADO** (proposta do agente), **PENDENTE** (depende de confirmação), **EXEMPLO FICTÍCIO**. Estados de implementação: **implementado**, **validado**, **planejado**.

Fontes:
- `plans/plan-006-fase-3-portal.md` (decisões e testes de aceitação);
- `progress.md` (entrada de 07/12/2026, Tarefa H) e `.superpowers/sdd/plan-006-fase-3-portal/progress.md` (ledger: rulings, minors adiados e portões);
- `.superpowers/sdd/plan-006-fase-3-portal/validacao-browseros.md` (roteiro no BrowserOS neo);
- `.superpowers/sdd/plan-006-fase-3-portal/revisao-final-correcoes-report.md` (números dos testes e correções da revisão final);
- relatórios por tarefa em `.superpowers/sdd/plan-006-fase-3-portal/tarefa-*-report.md`;
- `git log f16f385..fase-3-portal` (commits listados na seção 2).

---

## 1. Resumo em cinco linhas

1. A Fase 3 está **implementada** no branch `fase-3-portal`, a partir da `main` (`f16f385`), com as Tarefas A a H. O portal do parceiro (`apps/portal`, porta 5281) mostra a cada conta de parceiro o seu nível, e só ele: números, funil, vendas, landings e avisos, além da lista de leads entregues nos níveis 2 e 3.
2. **Validado no BrowserOS neo** com três contas de teste (Canella & Santos no nível 1, AVENOS no nível 2, Free Automóveis no nível 3), em 1280, 1440 e 390 px. O isolamento entre contas, o bloqueio pelo CRM, a entrega, a mudança de etapa e a venda pelo parceiro foram conferidos na tela.
3. **Testes:** API 671, CRM 160, portal 42, arquitetura 17 (dentro da API). `pnpm verificar` verde (26 tarefas) e `pnpm audit --audit-level high` sem alerta alto (1 moderada, abaixo do limiar).
4. **Não validado:** e-mail real (o adaptador de e-mail é falso, o Resend segue desligado), celular real, leitores de tela, convite pelo link de aceite do Clerk, token cruzado na tela e a revisão formal do `guardiao-da-marca` sobre as telas finais. A lista completa está na seção 6.
5. **Falta:** o merge (decisão do usuário), a revisão formal de marca e de segurança do branch, a copy final (ainda `[PENDENTE]` em quatro pontos), a base legal e o aceite LGPD para mostrar dado pessoal ao parceiro, e a instância de produção do Clerk.

---

## 2. O que a Fase 3 entregou

Estado: **implementado** nas Tarefas A a H. Commits do branch, em ordem.

| Tarefa | O que existe | Commits |
| --- | --- | --- |
| A. Contas de portal e autenticação (`acesso`) | Contas de portal com estados `CONVIDADA`, `ATIVA` e `BLOQUEADA`; login do portal por token do Clerk, com a sessão montada a partir do banco do CRM; rotas do CEO em `/api/crm/v1/contas-portal` | `f043fc0` |
| B. Política do portal e leituras por nível (`parceiros`) | `PoliticaPortal` (filtrar e permitir); rotas de leitura em `/api/portal/v1` (`resumo`, `funil`, `landings`, `leads`, `leads/:id`, `vendas`, `avisos`); visão `painel.landings_conta` | `8070e5f` |
| C. Entrega, etapa pelo parceiro e venda (`atendimento`, `vendas`, `parceiros`) | `POST /api/crm/v1/atendimento/leads/:id/entregar` e `corrigir-etapa` (gestor, com motivo); `POST /api/portal/v1/leads/:id/etapa` e `/venda` (nível 3); módulo `vendas` com a `Venda` de origem `PORTAL` e o índice único `leadAtivoId`; visão `painel.vendas_conta` | `86ece7d` |
| D. Avisos ao parceiro (`notificacoes`) | Canais `PORTAL` e `EMAIL`; modelos de mensagem versionados; adaptador Resend escrito e **desligado** (provedor padrão falso); envio `RECUSADO` como estado final | `6c7d561`, correções `31adbc2` |
| E. Telas de contas de portal no CRM | Bloco de contas de portal em Configuração (convidar, liberar, bloquear); entrega ao parceiro e aviso de entrega na ficha do lead | `cf9b4a9`, correções `f79fb1b` |
| F. App do portal (`apps/portal`) | Login pelo Clerk, casca, estados de sem acesso e de configuração ausente; Work Sans auto-hospedada; cabeçalhos de segurança do servidor | `0c8eab1` |
| G. Telas do portal | Início, Funil, Leads, Lead, Vendas, Landings e Avisos; ações do lead (mover etapa e registrar venda) no nível 3; detalhe do lead com as etapas do funil, sem dado pessoal | `1fcc10f`, `fefee64`, `c0be636` |
| H1. CLI de demonstração (`apps/api`) | `semear-demo-portal`: recusa `NODE_ENV=production`; idempotente; contas, leads e entregas EXEMPLO FICTÍCIO | `4aab354` |
| H. Revisão final do branch | Revisão Opus com correções em rodada única (8 itens); re-revisão escopada aprovou 8 de 8 | `1646acd` |
| H. Documentação de fechamento | Este relatório, `progress.md`, `AGENTS.md`, `docs/pendencias.md`, `docs/03`, `docs/09`, `docs/13` e `docs/adr-001-stack.md` §4 | commit `docs: fechamento da Fase 3 (plano 006, Tarefa H)` |

Base do plano: `fd42211` (plano aprovado em 07/12/2026).

**Regras de produto implementadas:**

- **Níveis (DEFINIDO):**
  - `1_AGREGADO`: só números (funil, vendas, landings). Nenhum nome, telefone ou e-mail em nenhuma resposta, nem nos avisos;
  - `2_LISTA`: números e lista só de leitura dos leads entregues;
  - `3_STATUS`: o mesmo, mais mover a etapa e registrar venda dos leads entregues.
- **Isolamento:** toda leitura e escrita é filtrada pela conta da sessão, no servidor. Lead de outra conta responde "Não encontrado".
- **Só CEO gerencia o portal (DEFINIDO):** a capacidade `portal.gerenciar` fica só com o perfil `CEO`. Ele libera, bloqueia e convida as contas.
- **Venda pelo parceiro (DEFINIDO):** mover para uma etapa Ganho exige valor em centavos maior que zero. A venda nasce com origem `PORTAL` e aparece em Vendas e na linha do tempo do lead como "Parceiro".
- **Venda só com registro explícito (DEFINIDO):** no CRM interno, a correção do gestor para Ganho não cria venda nesta fase. A origem `GESTOR` fica para a Fase 7.
- **Jornadas separadas:** o portal só recebe leads de `COMPRADOR_PARCEIRO`. Afiliados e empresas não aparecem no portal.
- **Sem dado pessoal em aviso:** o aviso de lead novo sai sem nome, telefone ou e-mail. O `leadId` só vai ao nível que pode ver o lead.
- **Bloqueio com efeito imediato:** o bloqueio pelo CRM também revoga as sessões da conta no Clerk. A aba aberta cai no login.
- **Sem CPF:** a regra da Fase 2 continua valendo.

---

## 3. Como foi validado

### Testes automáticos

| Momento | Resultado |
| --- | --- |
| Revisão final, correções (`1646acd`) | API 671 testes em 87 arquivos (base 666, mais 5 novos); CRM 160 testes; portal 42 testes em 13 arquivos; kernel 7; arquitetura 17 (2 arquivos, dentro da suíte da API) |
| Portão final (`pnpm verificar`, com `VITE_*` de teste nos builds) | Rc 0, 26 tarefas com sucesso (lint, typecheck, test, build e `check:bundle`, que confere que Phosphor e Work Sans não entram no bundle do CRM) |
| `pnpm audit --audit-level high` | Rc 0; 1 vulnerabilidade moderada, abaixo do limiar, a mesma que já existia na Fase 2 |

Testes de aceitação e de risco pelo nome (os citados nos relatórios de tarefa):

- **Isolamento e dado pessoal:** `nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta`, `sessao_portal_nao_acessa_rotas_do_crm`, `sessao_crm_nao_acessa_rotas_do_portal`, `conta_de_portal_nao_entra_no_crm`, `email_nivel2e3_com_link_para_portal_sem_dado_no_url`, `token_so_em_memoria`.
- **Venda e entrega:** `vendas_e_porta_obrigatoria_do_atendimento`, `correcao_do_gestor_para_ganho_nao_cria_venda`, `registro_com_indice_unico_devolve_conflito_limpo` (PostgreSQL de teste, sem exceção nem `25P02`), `vendeu_duas_vezes_gera_uma_venda` (a segunda chamada responde `LEAD_JA_NA_ETAPA`).
- **Contas de portal:** `liberar_conta_nao_vinculada_reenvia_convite`.
- **Avisos:** `modelo_sem_nivel_duplicado_falha` (índice único com `NULLS NOT DISTINCT` em `modelo_mensagem`, para o nível nulo).
- **Demonstração:** `demo_recusa_producao`, `demo_idempotente`, `demo_sem_conta_de_parceiro_pula_sem_criar_conta`.

Um ponto de teste: o teste de correção do gestor para Ganho (`correcao_do_gestor_para_ganho_nao_cria_venda`) passou na primeira execução, porque é teste de caracterização. O comportamento já era esse e a regra não mudou.

### Validação no BrowserOS neo (07/12/2026)

Ambiente: Docker `crm-operacao-mosaico` (API, CRM e portal), app Clerk de desenvolvimento do portal, CEO de desenvolvimento logado no CRM. Níveis definidos pelo CEO e conferidos no formulário: Canella & Santos `1_AGREGADO`, AVENOS `2_LISTA`, Free Automóveis `3_STATUS`. Convites pelo CRM para as três contas: outbox processou 3, com 0 falhas.

Resultados por conta:

- **Canella & Santos (nível 1):** menu com Início, Funil, Vendas, Landings e Avisos, sem Leads. Nenhum nome, telefone ou e-mail em `/`, `/funil`, `/vendas`, `/landings` e `/avisos`. Números contam 6 entradas. Aviso "Lead entregue" sem dado pessoal, depois de nova entrega pelo CRM. Os três primeiros leads não geraram aviso porque a conta ainda estava `CONVIDADA`: por desenho, só conta `ATIVA` recebe aviso.
- **AVENOS (nível 2):** lista só com os 3 leads entregues; detalhe sem ações; Início conta os 6 leads.
- **Bloqueio:** o CEO bloqueou a AVENOS no CRM. A sessão aberta caiu no login (mais forte que o plano, que previa "Sem acesso" na próxima ação). Novo login com a conta bloqueada mostrou "Sem acesso". Liberar devolveu o acesso.
- **Free Automóveis (nível 3):**
  - `/leads/<id de lead da AVENOS>` mostra "Não encontramos esse registro" (isolamento);
  - mover de Novo para Em contato funcionou;
  - "Registrar venda" sem valor mostra "Informe o valor da venda.";
  - com R$ 1.500,00, o lead vai para Ganho, fica encerrado no portal e a venda aparece em Vendas como "Registrada pelo portal";
  - no CRM, a linha do tempo mostra "Parceiro" nos dois movimentos; o CEO vê "Corrigir etapa" e corrige com motivo; a correção de Ganho para Qualificado exigiu próxima ação. Depois da correção, a venda sumiu do portal (0 vendas) e o lead voltou a Qualificado.
- **Responsividade (1280, 1440 e 390 px):** Work Sans carregada; nenhuma tela com rolagem horizontal da página (largura de rolagem igual à largura da janela). A 390 px, a barra de abas rola e corta "Avisos" (ver seção 6).
- **Token cruzado:** o `fetch` do portal para a API do CRM é barrado pelo CORS. A recusa de token entre sessões está coberta pelos testes `sessao_portal_nao_acessa_rotas_do_crm` e `sessao_crm_nao_acessa_rotas_do_portal`.

### Revisões

- **Por tarefa:** revisão Opus (esforço baixo) em cada tarefa, com lente de segurança. Achados corrigidos na tarefa ou registrados como minor. O `guardiao-da-marca` rodou nas tarefas D, E e G e devolveu "Ajustes"; os itens importantes foram corrigidos.
- **Final do branch:** revisão Opus com as lentes de segurança e de marca. Importantes: porta `vendas` opcional (virou obrigatória), correção do gestor para Ganho sem venda (documentada e testada) e conflito de índice único dentro da transação (virou teste de integração). Re-revisão escopada aprovou 8 de 8 itens.
- **Formal:** o subagente `revisor-seguranca` e o `guardiao-da-marca` **não têm registro de execução sobre o branch inteiro** no ledger. A segurança foi coberta pelas revisões de tarefa e pela revisão final. Ver seção 7.

---

## 4. Decisões que mudaram durante a execução

Lista completa, com o porquê e o custo se errado, está em `.superpowers/sdd/plan-006-fase-3-portal/progress.md` (seção "Rulings"). Resumo:

- **Colunas de entrega na Tarefa B.** `entregue_em` e `entregue_por_id` entraram em `atendimento.lead` na Tarefa B (migration `20261207133433_atendimento_entrega`), porque a leitura de "entregues" precisava delas antes de a Tarefa C existir.
- **Migration editada depois de aplicada, só no ambiente de desenvolvimento.** A migration `20261207133433_atendimento_entrega` foi editada depois de aplicada no `crm_dev`, para incluir um `CHECK` que faltava. O coordenador aplicou o `CHECK` e alinhou o checksum, sem reset e sem apagar dados. Não houve alteração em produção (não existe produção).
- **Etapas no detalhe do lead.** Nos níveis 2 e 3, o detalhe do lead traz as etapas do funil (`{id, nome, categoria}`), sem dado pessoal. Sem isso, mover e vender ficavam bloqueados no portal. No CRM, o detalhe do lead ganhou `entregueEm` e `controleEtapa`.
- **Texto "Página não encontrada" no nível 1.** Mantido (ver seção 6).
- **Achado do guardião rejeitado.** O aviso de "GANHO no CRM sem valor vira beco sem saída" foi rejeitado: a exigência de valor vale só para a ação do parceiro. No CRM interno, Ganho não cria venda nesta fase.
- **Redact do pino com profundidade 1, adiado.** Os logs atuais só carregam ids. Risco registrado (seção 7).
- **Venda e conflito concorrente.** O defeito de P2002 dentro da transação (que daria `25P02` e 500) foi investigado e **não se reproduziu** no código atual. Ficou um comentário fixando a regra e um teste de regressão.
- **Números do painel do portal.** Todos os leads da conta contam; a lista com dado pessoal mostra só os entregues. Período de 7, 30 ou 90 dias, padrão de 30.
- **Dependência nova.** `recharts@3.11.0` no portal, a mesma versão do CRM, para o gráfico do funil. Carregada só na rota `/funil` (lazy). Justificativa no `progress.md`, entrada da Tarefa G. Índice inicial do portal: 663 kB (193 kB em gzip), antes 965 kB.

---

## 5. Efeitos da CLI `semear-demo-portal`

A CLI cria dados de demonstração. Ela é manual, não roda no boot, e recusa `NODE_ENV=production` antes de abrir o banco. Efeitos, para quem for rodá-la:

- **Horário do CEO:** o CEO recebe horário EXEMPLO FICTÍCIO (8h às 18h, seg. a sex.) **só se não houver horário configurado**. Sem horário, a chave de atendimento não ativa.
- **Disponibilidade do CEO não é ligada.** O interruptor continua como estava. Com ele desligado, os leads caem na fila reserva.
- **Filas EXEMPLO por conta:** uma fila `EXEMPLO FICTÍCIO Fila · <conta>`, com horário e prazo EXEMPLO. O **CEO entra como membro** dessas filas. Se a fila já existir e estiver inativa, a CLI a reconfigura.
- **Chave existente e inativa não é reativada.** A CLI falha com `CHAVE_INATIVA_EXISTENTE`, porque a desativação pode ter sido decisão do CEO.
- **Conta de parceiro ausente:** a CLI informa e pula, sem criar a conta.
- **Volume:** por conta, 1 oferta, 1 campanha, 1 nicho, 1 chave, 1 fila e 6 leads; 3 entregas. Para as três contas: 18 leads e 9 entregues.
- **Idempotência:** a segunda rodada não muda nada (mesmas contagens, sem leads novos). Os leads têm chave determinística.
- **Logs:** só ids, contagens e códigos de erro. Nome, telefone e e-mail não saem.
- **Avisos:** os eventos ficam no outbox para o worker. A CLI não envia nada.

Rodada: a CLI foi executada no Docker local, com as três contas, e a validação de navegador foi feita sobre esses dados. Não foi executada pela tarefa contra `crm_dev` por decisão de escopo.

---

## 6. O que NÃO foi validado

- **E-mail real.** O adaptador de e-mail é falso. O Resend segue desligado e nenhum e-mail saiu. Os modelos de aviso estão com copy `[PENDENTE]` e um modelo sem revisão da marca vira `RECUSADO`, que é estado final.
- **Convite pelo link de aceite do Clerk.** As contas de teste foram criadas direto na instância de desenvolvimento, sem senha. Elas entraram por sessões de teste de uso único. O fluxo real de aceite do convite não foi exercitado.
- **Atendente sem poder de mover lead entregue de nível 3.** Só há o CEO de desenvolvimento no navegador. Coberto por teste automático.
- **Token cruzado na tela.** O CRM já estava logado com o CEO no mesmo navegador. A recusa está coberta por teste.
- **Atendente movendo para Ganho no CRM sem valor.** O ruling da Tarefa E pedia verificar que o atendente não recebe erro inesperado. Não foi conferido no navegador, e não há teste específico para esse caso (a regra de valor vale só para o parceiro).
- **Celular real e toque real.** A emulação não ativa `pointer-coarse`.
- **Leitores de tela.** Não testados.
- **Revisão formal do `guardiao-da-marca`** sobre as telas finais do portal. Ver seção 7.

Divergências com o plano, encontradas na validação:

- **`/leads` no nível 1.** O plano esperava "Sem permissão". O portal mostra "Página não encontrada", porque a rota exige nível e responde como inexistente, para não revelar que a rota existe. A API responde `403 SEM_PERMISSAO` (teste `nivel1_nao_recebe_dado_pessoal_em_nenhuma_resposta`). Mantido nesta fase; se a regra mudar, troca-se um componente.
- **Barra de abas a 390 px.** A barra rola e corta o item "Avisos". Não bloqueia o uso, mas é ajuste de tela pendente.

---

## 7. Riscos e pendências

| Risco | Situação | Mitigação |
| --- | --- | --- |
| Copy não revisada pela marca | `[PENDENTE]` em quatro pontos do portal: contato da Mosaico (duas telas), acessos (Landings) e rótulo de campo (detalhe do lead). Textos de tela novos e tipos de aviso ainda sem aprovação. Não há registro de revisão final do `guardiao-da-marca` sobre as telas | Revisão antes do deploy; `[PENDENTE]` some quando a Mosaico confirmar os textos |
| Compartilhamento de dado pessoal com o parceiro | Níveis 2 e 3 veem nome, telefone e e-mail dos leads entregues. Base legal e texto de aceite são **PENDENTE (jurídico)**. Explicação do efeito da entrega ao parceiro também `[PENDENTE]` | Bloqueia o portal em produção (`docs/pendencias.md` §2) |
| E-mail não enviado de verdade | Adaptador falso; modelos `[PENDENTE]`; Resend desligado | Ligar só com domínio verificado, modelos revisados e autorização expressa |
| Clerk de produção | App de desenvolvimento criado e configurado (cadastro restrito, login por senha, sem MFA obrigatório). Produção pendente | Decisão do usuário e autorização expressa; `docs/pendencias.md` §6 |
| Ambiente de teste reparado à mão | Em `crm_teste`, durante o item 4 da revisão final: o índice foi recriado, um registro de migração falho foi removido e a tabela `modelo_mensagem` foi esvaziada. Só o banco de teste, descartável; `crm_dev` não foi afetado | Nada a fazer; registrado |
| Arquivo `.env.example` fora do commit | `.env.example` aparece modificado no working tree, sem commit. Não foi editado por este relatório nem pela tarefa de docs | Responsável confere o diff antes do merge |
| Revisão formal do branch | `revisor-seguranca` e `guardiao-da-marca` sem execução registrada sobre o branch inteiro | Rodar antes do merge |
| Minors adiados | Redact do pino com profundidade 1; comentário de `registrar-venda` depende de o chamador não consultar a transação após conflito; filtro de nicho sem controle na tela do portal; no CRM, botão Bloquear sem estado de carregamento e erro de correção de etapa sem `aria-describedby`. Lista completa no ledger e em `docs/pendencias.md` §14 | Próximo ciclo |

---

## 8. Bloco de entrega (GOVERNANCA)

```yaml
entrega:
  titulo: "Fase 3 — Portal do parceiro (plano 006)"
  status: aguardando_aprovacao
  fontes:
    - "plans/plan-006-fase-3-portal.md — Tarefas A a H e testes de aceitação"
    - "docs/09-contratos-api-e-seguranca.md — seção Portal do parceiro"
    - "docs/13-painel-e-kpis.md — seção Painel do portal"
    - ".superpowers/sdd/plan-006-fase-3-portal/validacao-browseros.md — roteiro e resultados"
  suposicoes:
    - "Canella & Santos, AVENOS e Free Automóveis são contas de teste em desenvolvimento; os níveis 1, 2 e 3 são os definidos pelo CEO de desenvolvimento"
    - "Leads, telefones, e-mails e valores são EXEMPLO FICTÍCIO"
    - "O bloqueio de conta revoga as sessões no Clerk, como o fluxo atual do CRM"
  pendencias:
    - "Copy do portal e dos avisos: [PENDENTE] (contato da Mosaico, acessos, rótulo de campo, modelos de e-mail)"
    - "Base legal e aceite LGPD para mostrar nome, telefone e e-mail ao parceiro (níveis 2 e 3)"
    - "Instância de produção do Clerk para o portal"
    - "Revisão formal do guardiao-da-marca e do revisor-seguranca sobre o branch"
    - "Texto explicando ao parceiro o efeito da entrega ao lead ([PENDENTE])"
    - "Ajuste da barra de abas em 390 px; /leads no nível 1 (Página não encontrada)"
  riscos:
    - "Portal exibe dado pessoal de leads entregues sem base legal definida (bloqueia produção)"
    - "E-mail não validado com envio real (adaptador falso; Resend desligado)"
    - "Arquivo .env.example modificado no working tree, fora do commit"
  verificacoes:
    identidade_verbal: false
    identidade_visual: false
    ativo_passivo: true
    alegacoes_comprovadas: true
    cta_e_links: true
    testes_executados:
      - "pnpm verificar (rc 0, 26 tarefas, com VITE_* de teste nos builds)"
      - "pnpm --filter @mosaico-crm/api test (671 testes, 87 arquivos)"
      - "pnpm --filter @mosaico-crm/crm test (160 testes)"
      - "pnpm --filter @mosaico-crm/portal test (42 testes, 13 arquivos)"
      - "pnpm --filter @mosaico-crm/api exec vitest run arquitetura (17 testes)"
      - "pnpm audit --audit-level high (sem alerta alto; 1 moderada)"
      - "Validação no BrowserOS neo: três contas de teste, 1280, 1440 e 390 px"
  acoes_externas_executadas:
    - "App Clerk do portal criado na instância de desenvolvimento (autorizado em 07/12/2026)"
    - "Três contas de teste e convites criados na instância de desenvolvimento, sem senha; entrada por sessões de teste de uso único"
    - "Código por e-mail ligado e desligado temporariamente no sign-in da instância de desenvolvimento; configuração devolvida ao estado anterior"
    - "Convites enviados pela outbox do CRM (3, sem falha) — sem envio por Resend"
    - "Nenhum push, PR, deploy, envio pelo Resend, DNS ou recurso de produção"
```

Notas sobre o bloco:

- `identidade_verbal` e `identidade_visual` estão **false**: o `[PENDENTE]` está nas telas e não há revisão final da marca sobre elas.
- `ativo_passivo` está **true**: o portal não mostra o selo Ativo/Passivo (conferido por busca no código do app), e as telas não citam esses termos.
- `alegacoes_comprovadas` está **true** porque o portal não traz número real nem caso: mostra só dados da própria conta no CRM.
- `cta_e_links` está **true**: as telas não têm link externo; o único endereço no código é o da licença da fonte. Os contatos estão como `[PENDENTE]`.

---

## 9. Próximos passos sugeridos (para o responsável decidir)

1. Conferir o diff de `.env.example` e decidir o merge do branch `fase-3-portal`.
2. Rodar `guardiao-da-marca` sobre as telas do portal e sobre os modelos de aviso.
3. Rodar `revisor-seguranca` sobre o branch inteiro (dados pessoais, isolamento, sessões e CORS).
4. Decidir a base legal e o texto de aceite antes de liberar o portal a um parceiro real.
5. Ajustar a barra de abas em 390 px e a mensagem de `/leads` no nível 1, se a decisão mudar.
