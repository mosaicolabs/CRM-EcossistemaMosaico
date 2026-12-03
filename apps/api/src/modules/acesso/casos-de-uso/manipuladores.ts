import { ehId, type EventoDeDominio, type Id, type ManipuladorDeEvento } from "@mosaico-crm/kernel";
import { USUARIO_CONVIDADO, USUARIO_DESATIVADO } from "../dominio/eventos.js";
import type { Identidade, RepositorioUsuarios } from "./portas.js";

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
