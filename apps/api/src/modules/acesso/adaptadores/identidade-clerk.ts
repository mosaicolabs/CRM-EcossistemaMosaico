import { verifyToken } from "@clerk/express";
import { falha, ok, type Resultado } from "@mosaico-crm/kernel";
import type { Identidade } from "../casos-de-uso/portas.js";

/** Subconjunto do `ClerkClient` que usamos. O cliente real o satisfaz; os testes injetam um falso. */
export interface ClienteClerkMinimo {
  users: {
    getUser(id: string): Promise<{
      primaryEmailAddressId: string | null;
      emailAddresses: {
        id: string;
        emailAddress: string;
        verification: { status: string } | null;
      }[];
    }>;
  };
  sessions: {
    getSessionList(params: {
      userId: string;
      status: "active";
      limit: number;
      offset: number;
    }): Promise<{ data: { id: string }[] }>;
    revokeSession(sessionId: string): Promise<unknown>;
  };
  invitations: {
    createInvitation(params: { emailAddress: string; ignoreExisting: boolean }): Promise<unknown>;
  };
}

export interface OpcoesIdentidadeClerk {
  cliente: ClienteClerkMinimo;
  chaveSecreta: string;
  /** Origens do front (`azp` do token). */
  origensPermitidas: string[];
  /** Verificação do JWT (padrão: `verifyToken` do `@clerk/express`). Injetável nos testes. */
  verificar?: (
    token: string,
    opcoes: { authorizedParties: string[]; secretKey: string },
  ) => Promise<{ sub?: string }>;
  /**
   * Diz se o usuário do provedor já está vinculado a um usuário do CRM. Se sim, o e-mail não é
   * buscado (só o primeiro login precisa dele). Sem esta função, o e-mail é sempre buscado.
   */
  jaVinculado?: (idExterno: string) => Promise<boolean>;
}

const MAX_PAGINAS_REVOGACAO = 20;
const POR_PAGINA = 100;

/** Adaptador do Clerk para a porta `Identidade`. Nada aqui registra e-mail, token ou mensagens do provedor. */
export class IdentidadeClerk implements Identidade {
  constructor(private readonly opcoes: OpcoesIdentidadeClerk) {
    // Lista vazia faria o Clerk pular a checagem de `azp`: aceitaria tokens de qualquer origem.
    if (opcoes.origensPermitidas.length === 0) {
      throw new Error("IdentidadeClerk exige ao menos uma origem permitida.");
    }
  }

  async verificarToken(
    token: string,
  ): Promise<Resultado<{ idExterno: string; emailVerificado: string | null }>> {
    const negado = () => falha("SEM_SESSAO", "Sessão ausente ou inválida.");
    const verificar = this.opcoes.verificar ?? verifyToken;
    let idExterno: string;
    try {
      const payload = await verificar(token, {
        authorizedParties: this.opcoes.origensPermitidas,
        secretKey: this.opcoes.chaveSecreta,
      });
      if (typeof payload.sub !== "string" || payload.sub.length === 0) return negado();
      idExterno = payload.sub;
    } catch {
      return negado();
    }

    try {
      if (this.opcoes.jaVinculado && (await this.opcoes.jaVinculado(idExterno))) {
        return ok({ idExterno, emailVerificado: null });
      }
      const usuario = await this.opcoes.cliente.users.getUser(idExterno);
      const principal = usuario.emailAddresses.find((e) => e.id === usuario.primaryEmailAddressId);
      const verificado = principal?.verification?.status === "verified" ? principal.emailAddress : null;
      return ok({ idExterno, emailVerificado: verificado });
    } catch {
      return falha("INDISPONIVEL", "Provedor de identidade indisponível.");
    }
  }

  async convidar(email: string): Promise<void> {
    // ignoreExisting: o outbox pode repetir a entrega sem falhar por convite já existente.
    await this.opcoes.cliente.invitations.createInvitation({ emailAddress: email, ignoreExisting: true });
  }

  async revogarSessoes(idExterno: string): Promise<void> {
    for (let pagina = 0; pagina < MAX_PAGINAS_REVOGACAO; pagina++) {
      // Sessões revogadas saem da lista de ativas: sempre a primeira página.
      const { data } = await this.opcoes.cliente.sessions.getSessionList({
        userId: idExterno,
        status: "active",
        limit: POR_PAGINA,
        offset: 0,
      });
      if (data.length === 0) return;
      for (const sessao of data) await this.opcoes.cliente.sessions.revokeSession(sessao.id);
    }
  }
}
