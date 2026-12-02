# 11 — Ambiente e deploy

Como o sistema vai rodar em desenvolvimento, homologação e produção. **Tudo aqui é PLANEJADO** ([ADR-001](adr-001-stack.md)): nada está instalado, provisionado ou publicado. **Toda ação externa** (criar conta, projeto, banco, túnel, DNS, deploy) **só acontece com autorização expressa na conversa**, uma de cada vez.

## Ambientes

| Ambiente | Banco | Onde roda | Dados | Estado |
| --- | --- | --- | --- | --- |
| **Desenvolvimento e teste** | PostgreSQL local no Docker | Máquina do desenvolvedor | Só de teste (`[PENDENTE]` e `EXEMPLO FICTÍCIO`); adaptadores de teste para os serviços externos | Planejado (T0.2) |
| **Homologação** | Neon, projeto/branch próprio, credenciais próprias | VPS + Cloudflare (como produção) ou `[PENDENTE: plano da Fase 0/1]` | Só de teste; site apontando para a API de homologação (T1.10) | Planejado |
| **Produção** | Neon, separado de homologação, com restauração a um ponto no tempo | VPS Hostinger + Cloudflare | Reais, só depois do aceite LGPD | Planejado; passo separado de cada fase |

Credenciais distintas por ambiente (DEFINIDO). Nunca usar o banco ou as credenciais do Sistema Comercial nem de outro produto.

## Desenvolvimento local

- **Docker Compose: um projeto por produto** (regra do workspace). Nome do projeto: `[PENDENTE: definido na T0.2]`.
- **PostgreSQL no Docker**, com volume persistente e healthcheck. Banco próprio deste produto.
- **Portas publicadas só em `127.0.0.1`** (nunca `0.0.0.0`). Números `[PENDENTE: definido na T0.2]`, sem conflitar com as já usadas na máquina (tabela em `../../Site-Mosaico/docs/11-docker-e-ambiente.md`: 5173, 5180, 5181, 5182, 5190, 4173 e 9010, que é o MCP do BrowserOS neo). Confira também a 5432 antes de usá-la.
- API, worker e frontends podem rodar no Docker ou com Node local; a escolha e os comandos saem da T0.2.
- Comandos: `[PENDENTE: definido na T0.2]` (instalar, subir o banco, aplicar migrations, rodar seed de teste, subir API, worker, CRM e portal).

## Topologia remota (planejada)

```text
crm.mosaicovende.com.br ──► Cloudflare Pages (app crm)
portal.mosaicovende.com.br ─► Cloudflare Pages (app portal)
*.mosaicovende.com.br ──────► Cloudflare Worker (landing-edge) ─► R2 (HTML e mídia publicados)
API ([PENDENTE: hostname]) ─► Cloudflare (TLS, WAF, limites) ─► Cloudflare Tunnel ─► VPS Hostinger
                                                                                  ├─ container api
                                                                                  └─ container worker
                                                                                        │
                                                                                 Neon (PostgreSQL)
```

Registros específicos (`crm.`, `portal.`, o da API) têm precedência sobre o curinga `*.mosaicovende.com.br`. O domínio canônico `mosaicovende.com.br` é DEFINIDO no ecossistema; registro e DNS ativos não estão comprovados.

### VPS Hostinger com Docker

- API e worker em **containers separados** (DEFINIDO).
- **Rede:** Cloudflare Tunnel e firewall bloqueando toda entrada; nenhuma porta de entrada aberta.
- **SSH:** só por chave, sem senha e sem root; de preferência também atrás do túnel/Access.
- **Containers:** usuário não-root, sistema de arquivos só leitura onde der, healthcheck, sem inspector do Node em produção.
- **Atualizações:** de segurança automáticas no sistema operacional e rebuild periódico das imagens.
- Custo assumido: a Mosaico mantém a VPS (atualizações, monitoramento do host, reinício de containers).

### Neon

- Projetos/branches separados para homologação e produção.
- **Papéis separados:** a aplicação usa um papel sem permissão de DDL; as migrations rodam com outro papel, só no CI/deploy.
- Produção: restauração a um ponto no tempo; **teste de restauração documentado antes de ir para produção**.

### Cloudflare

- **Tunnel** (exposição da VPS), **Pages** (CRM e portal), **Worker + R2** (landings), **Turnstile** (anti-robô), **DNS curinga** (landings).
- CSP e `frame-ancestors 'none'` nos dois apps; CRM e portal `noindex`; landings `noindex` em homologação.

### Sentry

- Front e back, com scrubbing de dados pessoais e **Session Replay desligado**.
- Source maps enviados só ao Sentry, nunca publicados.

## Variáveis de ambiente

Só **nomes**, nunca valores, em qualquer documento. A lista final fica no `.env.example` criado na T0.2 (`[PENDENTE: nomes finais]`). Categorias previstas:

| Categoria | Onde | Segredo? |
| --- | --- | --- |
| Conexão do banco (papel da aplicação) | api, worker | Sim |
| Conexão do banco (papel de migration) | só CI/deploy | Sim |
| Chave secreta do Clerk e segredo do webhook do Clerk | api | Sim |
| Chave publicável do Clerk | crm, portal (`VITE_*`) | Não |
| Chave do Resend | api/worker | Sim |
| Credenciais da Z-API e segredo do webhook | api/worker | Sim |
| Credenciais do Meta e segredo do webhook | api/worker | Sim |
| Chave secreta do Turnstile | api | Sim |
| Chave pública do Turnstile | landings, site (`VITE_*` ou equivalente) | Não |
| Credenciais do R2 | api/worker | Sim |
| Chave de criptografia do CPF (fora do banco) | api | Sim |
| DSN do Sentry | api, worker, crm, portal | O do navegador é público |
| URLs públicas (API, CRM, portal) e origens do CORS | todos | Não |
| Credencial de integração do ECOA e do Sistema Comercial | api | Sim |

Regras:
- segredos nos secrets do GitHub e no ambiente da VPS; **nunca** em commit, documento, bundle ou `VITE_*`;
- `.env` fora do Git; `.env.example` só com nomes e placeholders;
- agentes não leem nem pedem `.env`, tokens, senhas, cookies ou dumps (regra 7 do workspace).

## CI/CD (planejado)

- **GitHub Actions:** `lint → test → build → deploy`, com `turbo run ... --filter=[base]` para rodar só o que mudou.
- `pnpm install` com **lockfile congelado**; `pnpm audit` e Dependabot.
- Testes de integração no CI com PostgreSQL efêmero (RECOMENDADO).
- Migrations aplicadas pelo papel de migration, só no pipeline de deploy.
- **Deploy só com autorização expressa**, por ambiente. Uma aprovação vale para aquela ação.
- Repositório **privado na organização mosaicolabs**, branch protegida e PR obrigatório ([12](12-fluxo-de-trabalho.md)).

## Ações externas que esta stack vai exigir (ADR §5)

Cada uma só com autorização expressa, no momento da fase que precisar dela:

- repositório privado na mosaicolabs;
- projetos e branches no Neon;
- aplicação no Clerk;
- Cloudflare: Tunnel, Pages, Worker, R2, Turnstile, DNS curinga;
- configuração da VPS Hostinger;
- Resend com domínio verificado;
- conta Z-API;
- apps no Meta;
- projeto no Sentry.

## Ir para produção

Passo separado de cada fase (spec §10, item 6). Exige, cada um com autorização:

1. aceite LGPD aprovado e versionado (jurídico);
2. hospedagem pronta (VPS, túnel, Neon de produção com teste de restauração);
3. domínio e DNS;
4. anti-robô ativo nos formulários públicos;
5. revisão do `revisor-seguranca` e do `guardiao-da-marca`.
