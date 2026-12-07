import express, { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { falha } from "@mosaico-crm/kernel";
import type { ContasParaPortal, Identidade, ObterSessaoPortal, SessaoPortal } from "../modules/acesso/index.js";
import { criarRotasParceiros, type ConsultasPortal, type Portal } from "../modules/parceiros/index.js";
import type { AvisosDoPortal } from "../modules/notificacoes/index.js";
import { enviarErro } from "./envelope.js";
import { autenticarPortal } from "./middlewares/autenticacao-portal.js";
import { cors } from "./middlewares/cors.js";
import { naoEncontrado } from "./middlewares/nao-encontrado.js";

/** Provedores do portal. Ausentes quando não há `CRM_PORTAL_CLERK_SECRET_KEY`. */
export interface DependenciasPortal {
  identidade: Identidade;
  obterSessao: Pick<ObterSessaoPortal, "executar">;
  contas: ContasParaPortal;
  /** Leituras do parceiro (plano 006, Tarefa B): números, funil, landings e leads entregues. */
  parceiros: ConsultasPortal;
  /** Ações do parceiro (plano 006, Tarefa C): mover a etapa e registrar a venda. */
  acoes: Portal;
  /** Avisos da conta de portal (plano 006, Tarefa D): `GET /avisos` e `POST /avisos/:id/lido`. */
  avisos: AvisosDoPortal;
}

export interface OpcoesRotasPortal {
  /** Origens de navegador do portal (`CRM_PORTAL_ORIGENS_PERMITIDAS`). Lista fechada. */
  origens: string[];
  /** Mesmo limite por IP do CRM, em balde próprio. */
  limiteRequisicoes: number;
  janelaLimiteMs: number;
  portal?: DependenciasPortal;
}

/**
 * Rotas de `/api/portal/v1`. Tem CORS, limite e JSON próprios, e responde sempre (inclusive 404 e
 * 503): nada cai nos middlewares do CRM. Sem o provedor do portal, responde 503 INDISPONIVEL.
 */
export function criarRotasPortal(opcoes: OpcoesRotasPortal): Router {
  const rotas = Router();
  rotas.use(cors(opcoes.origens));

  if (!opcoes.portal) {
    rotas.use((_req, res) => {
      enviarErro(res, { codigo: "INDISPONIVEL", mensagem: "Portal indisponível neste ambiente." });
    });
    return rotas;
  }
  const portal = opcoes.portal;

  rotas.use(
    rateLimit({
      windowMs: opcoes.janelaLimiteMs,
      limit: opcoes.limiteRequisicoes,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (_req, res) => {
        enviarErro(res, { codigo: "LIMITE", mensagem: "Muitas requisições. Tente mais tarde." });
      },
    }),
  );
  rotas.use(express.json({ limit: "100kb" }));
  rotas.use(autenticarPortal({ identidade: portal.identidade, obterSessao: portal.obterSessao }));

  // Sessão do parceiro: conta e nível atuais do catálogo. Sem e-mail, sem dado pessoal.
  rotas.get("/sessao", async (_req, res, next) => {
    res.locals["rotaModelo"] = "/api/portal/v1/sessao";
    const sessao = res.locals["sessaoPortal"] as SessaoPortal;
    const conta = await portal.contas.buscar(sessao.contaId);
    if (!conta || conta.tipo !== "PARCEIRO" || conta.nivelPortal === null) {
      next(falha("SEM_PERMISSAO", "Sem permissão para acessar o portal.").erro);
      return;
    }
    res.set("Cache-Control", "no-store");
    res.json({ contaId: sessao.contaId, nomeConta: conta.nome, nivel: sessao.nivel });
  });

  // Leituras do parceiro (Tarefa B): todas depois da sessão, com a política em cada rota.
  rotas.use(criarRotasParceiros(portal.parceiros, portal.acoes, portal.avisos));

  rotas.use(naoEncontrado);
  return rotas;
}
