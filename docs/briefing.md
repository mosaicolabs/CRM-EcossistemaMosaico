# Briefing — CRM Operação Mosaico

Criado em 2026-12-02. Use as etiquetas OFICIAL / DEFINIDO / RECOMENDADO / PENDENTE / EXEMPLO FICTÍCIO (ver `../../docs/GOVERNANCA.md`). O detalhamento completo está em [spec.md](spec.md), o PRD aprovado em 02/12/2026.

## 1. Contexto

- **Problema que resolve (DEFINIDO):** a Mosaico vai captar por várias frentes ao mesmo tempo, com tráfego pago. Não existe um lugar que receba esses leads, distribua o atendimento (inclusive pelo WhatsApp), registre o resultado e mostre a operação inteira ao CEO. Hoje nada disso tem dono, prazo nem métrica.
- **Por que agora (DEFINIDO):**
  - o Site Mosaico (Renda Mosaico + `/para-empresas`) está pronto no frontend, mas não tem banco e passa a enviar ao CRM;
  - as landing pages dos parceiros e o ECOA vão começar a captar.
- **Frente de negócio:** operação interna, servindo às três frentes:
  - Serviços Mosaico;
  - Renda Mosaico;
  - parceiros do portfólio: Canella & Santos, AVENOS, Free Automóveis, Rádio 88 FM/ECOA e Bravite Tech.

## 2. Público e jornada

**Públicos (DEFINIDO):**
- **Internos:** CEO/gestor geral, gestores por parceiro, gestor de afiliados, atendentes/SDR.
- **Externo:** os parceiros clientes, no portal, com um login por empresa.

**Jornadas no banco único**, em entidades separadas, nunca fundidas (DEFINIDO):
- `AFILIADO`: Renda Mosaico;
- `EMPRESA`: serviços Mosaico;
- `COMPRADOR_PARCEIRO`: landings dos parceiros, ECOA e Lead Ads.

**Resultado esperado:**
- todo lead tem dono, prazo e próximo passo;
- o parceiro vê os resultados no portal;
- o CEO vê funil, equipe, dinheiro e marketing.

## 3. Oferta

**Serviços Mosaico (OFICIAL, `../../docs/MARCA.md`):** os cinco serviços. A aquisição ATIVA ou PASSIVA de cada um é registrada no catálogo como estratégia interna, nunca mostrada no portal.

| Serviço | Aquisição |
| --- | --- |
| Diagnóstico de vendas | ATIVA |
| Geração de leads | ATIVA |
| Consultoria comercial | PASSIVA |
| Operação de vendas | PASSIVA |
| Palestras comerciais | PASSIVA |

**Parceiros:** os do `../../docs/ECOSSISTEMA.md` §2. Ofertas, nichos e campanhas reais são **PENDENTE** e são cadastrados no catálogo do CRM.

**Dados verificados:** nenhum preço, comissão, prazo ou meta. Todos são **PENDENTE**.

## 4. Escopo do MVP

A primeira entrega de ponta a ponta é a Fase 1, Captura + fila (DEFINIDO). O roteiro completo está em [../plans/plan-001-plano-mestre.md](../plans/plan-001-plano-mestre.md).

| Dentro (Fase 0 + Fase 1) | Fora (fases seguintes ou nunca) |
| --- | --- |
| Fundação: módulos com Arquitetura Limpa, acesso interno com 2FA, auditoria, outbox, design system | Afiliados ponta a ponta (Fase 2), portal (3), WhatsApp (4), landings (5), Meta (6), vendas e comissões (7) |
| Porta pública de leads com chave de formulário, idempotência, dedupe na jornada e atribuição | Disparo em massa pelo WhatsApp (**nunca**) |
| Catálogo mínimo, filas, carteiras, rodízio, prazos em horário útil, reserva do gestor | Importação de bases antigas, lead de parceiro para afiliado, API de Conversões do Meta (depois) |
| Funil padrão + funis por conta, próxima ação obrigatória, linha do tempo | Pagamento de comissões, conciliação, emissão fiscal |
| Painel inicial (funil e equipe) | Substituir o Sistema Comercial Mosaico |
| Site Mosaico enviando ao CRM em **homologação** | Produção (exige aceite LGPD e autorizações) |

## 5. Dados e integrações

**Dados pessoais coletados (DEFINIDO):**
- nome e contato (telefone e e-mail);
- CEP (ViaCEP), quando o formulário pedir;
- CNPJ opcional de empresas;
- **CPF só na formalização do afiliado aprovado**, criptografado;
- **nada de cartão**.

**Destino:** o banco do CRM (PostgreSQL/Neon). O responsável é definido pela fila e pela carteira. Os responsáveis reais são **PENDENTE**.

**Integrações (DEFINIDO, por fase):**
- Clerk: login;
- Resend: e-mail;
- Z-API: WhatsApp, um número;
- Meta: Ads, orgânico, Lead Ads;
- Cloudflare: Tunnel, Pages, Worker, R2, Turnstile;
- Sentry;
- ECOA, por API;
- Sistema Comercial Mosaico: propostas e contratos de afiliados; liberação de afiliado manual agora, automática depois.

Nenhuma está configurada. Cada uma exige autorização expressa.

**LGPD:** base legal, aceite, compartilhamento com o parceiro, retenção e uso de IA estão **PENDENTE (jurídico)**.

## 6. Aprovação e publicação

- **Quem aprova:** o usuário responsável pela Mosaico. O papel formal está **PENDENTE**.
- **Domínio / ambiente:**
  - `crm.` e `portal.mosaicovende.com.br`;
  - landings em `*.mosaicovende.com.br`;
  - API na VPS Hostinger via Cloudflare Tunnel.

  Tudo **planejado**: nada provisionado.
- **Critérios de aceite:** os de cada tarefa do plano mestre (testes de aceitação e validação no BrowserOS neo), mais os cinco itens do "Foco de revisão".

## 7. Métricas

**Eventos de domínio** (fonte: banco do CRM):
- `LeadRecebido`, `LeadAtribuido`, `PrazoEstourado`, `EtapaAlterada`;
- `LeadEntregue`, `VendaRegistrada`, `AfiliadoAprovado`, `MensagemRecebida`.

**Outras fontes:**
- gasto e orgânico vêm do Meta, com a data da sincronização;
- acessos das landings vêm de uma contagem agregada (Fase 5).

Venda só existe com registro explícito de quem tem autoridade.

## 8. Pendências abertas

Ver [pendencias.md](pendencias.md).
