import { ehId, type EventoDeDominio, type Id, type ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { CONTA_PORTAL_BLOQUEADA, CONTA_PORTAL_CONVIDADA, USUARIO_CONVIDADO, USUARIO_DESATIVADO } from "../dominio/eventos.js";
import type { Identidade, RepositorioContasPortal, RepositorioUsuarios } from "./portas.js";

export interface DependenciasManipuladores {
  usuarios: RepositorioUsuarios;
  identidade: Identidade;
}

function usuarioIdDoEvento(evento: EventoDeDominio): Id | null {
  const dados = evento.dados as { usuarioId?: unknown } | null;
  const id = dados?.usuarioId;
  return ehId(id) ? id : null;
}

/**
 * Manipuladores do outbox do módulo `acesso`, indexados pelo tipo do evento. É aqui, e só aqui,
 * que a porta `Identidade` é chamada. O e-mail e o idExterno são lidos do repositório na hora de
 * processar, para a linha do outbox não carregar dado pessoal. São idempotentes: se o usuário
 * mudou de estado ou sumiu, não fazem nada.
 */
export function criarManipuladoresAcesso(
  deps: DependenciasManipuladores,
): Record<string, ManipuladorDeEvento> {
  return {
    [USUARIO_CONVIDADO]: async (evento) => {
      const id = usuarioIdDoEvento(evento);
      if (!id) return;
      const usuario = await deps.usuarios.buscarPorId(id);
      if (!usuario || usuario.estado !== "CONVIDADO") return;
      await deps.identidade.convidar(usuario.email);
    },
    [USUARIO_DESATIVADO]: async (evento) => {
      const id = usuarioIdDoEvento(evento);
      if (!id) return;
      const usuario = await deps.usuarios.buscarPorId(id);
      if (!usuario || usuario.idExterno === null) return;
      await deps.identidade.revogarSessoes(usuario.idExterno);
    },
  };
}

export interface DependenciasManipuladoresPortal {
  contasPortal: RepositorioContasPortal;
  /**
   * Identidade do app Clerk do PORTAL (nunca a do CRM). `null` sem `CRM_PORTAL_CLERK_SECRET_KEY`:
   * então o manipulador lança e o outbox tenta de novo (com backoff, e FALHOU depois de esgotar).
   */
  identidade: Identidade | null;
}

/** Mensagem de falha sem nenhum dado da conta (nem e-mail, nem id). */
const PORTAL_SEM_IDENTIDADE = "Identidade do portal não configurada.";

function contaPortalIdDoEvento(evento: EventoDeDominio): Id | null {
  const dados = evento.dados as { contaPortalId?: unknown } | null;
  const id = dados?.contaPortalId;
  return ehId(id) ? id : null;
}

/**
 * Efeitos das contas de portal no Clerk do portal: convite (conta ainda CONVIDADA) e revogação de
 * sessões (conta com identidade vinculada). Lê o e-mail e o idExterno na hora de processar, e
 * são idempotentes: conta que mudou de estado não gera efeito. Nunca grava e-mail em log.
 */
export function criarManipuladoresPortal(deps: DependenciasManipuladoresPortal): Record<string, ManipuladorDeEvento> {
  return {
    [CONTA_PORTAL_CONVIDADA]: async (evento) => {
      const id = contaPortalIdDoEvento(evento);
      if (!id) return;
      const conta = await deps.contasPortal.buscarPorId(id);
      if (!conta || conta.estado !== "CONVIDADA" || conta.idExterno !== null) return;
      if (!deps.identidade) throw new Error(PORTAL_SEM_IDENTIDADE);
      await deps.identidade.convidar(conta.email);
    },
    [CONTA_PORTAL_BLOQUEADA]: async (evento) => {
      const id = contaPortalIdDoEvento(evento);
      if (!id) return;
      const conta = await deps.contasPortal.buscarPorId(id);
      if (!conta || conta.idExterno === null) return;
      if (!deps.identidade) throw new Error(PORTAL_SEM_IDENTIDADE);
      await deps.identidade.revogarSessoes(conta.idExterno);
    },
  };
}
