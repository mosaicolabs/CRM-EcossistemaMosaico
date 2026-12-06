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
  ) => Promise<{ sub?: string; exp?: number }>;
  /**
   * Diz se o usuário do provedor já está vinculado a um usuário do CRM. Se sim, o e-mail não é
   * buscado (só o primeiro login precisa dele). Sem esta função, o e-mail é sempre buscado.
   */
  jaVinculado?: (idExterno: string) => Promise<boolean>;
  /** Por quanto tempo o e-mail buscado no Clerk é lembrado (ms). Padrão 60 s; 0 desliga. */
  ttlEmailMs?: number;
  /** Relógio em ms (injetável nos testes). */
  agoraMs?: () => number;
}

const TTL_EMAIL_PADRAO_MS = 60_000;
const MAX_EMAILS_EM_CACHE = 500;

/**
 * Motivos do `TokenVerificationError` (`@clerk/backend`, campo `reason`) em que o problema é
 * nosso ou do Clerk (JWKS inacessível, chave ou configuração), não do token. Os demais motivos
 * (expirado, assinatura, `azp`, `kid` etc.) continuam sendo sessão inválida.
 */
const MOTIVOS_DE_INDISPONIBILIDADE = new Set([
  "jwk-remote-failed-to-load",
  "jwk-failed-to-resolve",
  "secret-key-invalid",
]);

/** Códigos de erro de rede do Node/undici que aparecem em `cause` quando o `fetch` falha. */
const CODIGOS_DE_REDE = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET",
]);

/**
 * `true` quando a verificação falhou por indisponibilidade (rede, JWKS, configuração), e não
 * porque o token é inválido. Na dúvida, devolve `false`: o pedido continua negado como 401.
 */
function falhaDeDisponibilidade(erro: unknown): boolean {
  if (!(erro instanceof Error)) return false;
  const motivo: unknown = (erro as { reason?: unknown }).reason;
  if (typeof motivo === "string") return MOTIVOS_DE_INDISPONIBILIDADE.has(motivo);
  if (erro.name === "AbortError" || erro.name === "TimeoutError") return true;
  if (erro instanceof TypeError && erro.message === "fetch failed") return true;
  const codigo: unknown = (erro.cause as { code?: unknown } | undefined)?.code;
  return typeof codigo === "string" && CODIGOS_DE_REDE.has(codigo);
}

const MAX_PAGINAS_REVOGACAO = 20;
const POR_PAGINA = 100;

/** Adaptador do Clerk para a porta `Identidade`. Nada aqui registra e-mail, token ou mensagens do provedor. */
export class IdentidadeClerk implements Identidade {
  /**
   * E-mail verificado por usuário do provedor, só em memória e por pouco tempo. Quem ainda não tem
   * convite repete requisição (polling, reconexão) e, sem isto, cada uma custaria uma chamada ao
   * Clerk. Só guarda o e-mail; a decisão de acesso é sempre refeita no CRM.
   */
  private readonly emails = new Map<string, { email: string | null; ate: number }>();

  constructor(private readonly opcoes: OpcoesIdentidadeClerk) {
    // Lista vazia faria o Clerk pular a checagem de `azp`: aceitaria tokens de qualquer origem.
    if (opcoes.origensPermitidas.length === 0) {
      throw new Error("IdentidadeClerk exige ao menos uma origem permitida.");
    }
  }

  async verificarToken(
    token: string,
  ): Promise<Resultado<{ idExterno: string; emailVerificado: string | null; expiraEm: Date }>> {
    const negado = () => falha("SEM_SESSAO", "Sessão ausente ou inválida.");
    const verificar = this.opcoes.verificar ?? verifyToken;
    let idExterno: string;
    let expiraEm: Date;
    try {
      const payload = await verificar(token, {
        authorizedParties: this.opcoes.origensPermitidas,
        secretKey: this.opcoes.chaveSecreta,
      });
      if (typeof payload.sub !== "string" || payload.sub.length === 0) return negado();
      idExterno = payload.sub;
      // Sem `exp` válido a sessão do tempo real nunca fecharia: recusa (fail-closed).
      if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= 0) return negado();
      expiraEm = new Date(payload.exp * 1000);
    } catch (erro) {
      // Clerk fora do ar não é sessão inválida: 503 evita mandar a pessoa sair e entrar de novo.
      if (falhaDeDisponibilidade(erro)) {
        return falha("INDISPONIVEL", "Não foi possível verificar a sessão agora. Tente de novo em instantes.");
      }
      return negado();
    }

    if (this.opcoes.jaVinculado) {
      let vinculado: boolean;
      try {
        vinculado = await this.opcoes.jaVinculado(idExterno);
      } catch {
        return falha("INDISPONIVEL", "Serviço temporariamente indisponível.");
      }
      if (vinculado) return ok({ idExterno, emailVerificado: null, expiraEm });
    }

    const agora = (this.opcoes.agoraMs ?? Date.now)();
    const ttl = this.opcoes.ttlEmailMs ?? TTL_EMAIL_PADRAO_MS;
    const lembrado = this.emails.get(idExterno);
    if (lembrado && lembrado.ate > agora) {
      return ok({ idExterno, emailVerificado: lembrado.email, expiraEm });
    }
    try {
      const usuario = await this.opcoes.cliente.users.getUser(idExterno);
      const principal = usuario.emailAddresses.find((e) => e.id === usuario.primaryEmailAddressId);
      const verificado = principal?.verification?.status === "verified" ? principal.emailAddress : null;
      if (ttl > 0) {
        this.emails.delete(idExterno);
        if (this.emails.size >= MAX_EMAILS_EM_CACHE) {
          const maisAntigo = this.emails.keys().next();
          if (!maisAntigo.done) this.emails.delete(maisAntigo.value);
        }
        this.emails.set(idExterno, { email: verificado, ate: agora + ttl });
      }
      return ok({ idExterno, emailVerificado: verificado, expiraEm });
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
