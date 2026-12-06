import { randomUUID } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import {
  FECHAMENTOS_TEMPO_REAL as FECHA,
  LIMITE_MENSAGEM_TEMPO_REAL_BYTES,
  PRAZO_AUTENTICACAO_TEMPO_REAL_MS,
  ROTA_TEMPO_REAL,
  mensagemClienteTempoReal,
  type MensagemServidorTempoReal,
} from "@mosaico-crm/contracts";
import type { Id, Resultado } from "@mosaico-crm/kernel";
import type { TempoReal } from "../casos-de-uso/portas.js";
import type { MensagemTempoReal, Sinal } from "../dominio/tempo-real.js";

export interface OpcoesTempoReal {
  /** Prazo para a primeira mensagem (`autenticar`). Padrão: 5 s. */
  prazoAutenticacaoMs: number;
  /** Intervalo do batimento (ping/pong + releitura do perfil). Padrão: 30 s. */
  batimentoMs: number;
  /** Conexões simultâneas por IP (IPv6 agrupado por /64). Padrão: 10. */
  maxPorIp: number;
  /** Conexões simultâneas no processo. Padrão: 2000. */
  maxConexoes: number;
  /** Mensagens do cliente por janela, por conexão. Padrão: 20 a cada 10 s. */
  maxMensagens: number;
  janelaMensagensMs: number;
}

const PADRAO: OpcoesTempoReal = {
  prazoAutenticacaoMs: PRAZO_AUTENTICACAO_TEMPO_REAL_MS,
  batimentoMs: 30_000,
  maxPorIp: 10,
  maxConexoes: 2000,
  maxMensagens: 20,
  janelaMensagensMs: 10_000,
};

/** O maior atraso aceito pelo `setTimeout` (~24,8 dias). */
const MAIOR_ATRASO = 2 ** 31 - 1;

export interface RegistroTempoReal {
  info(dados: Record<string, string | number>, mensagem: string): void;
  warn(dados: Record<string, string | number>, mensagem: string): void;
}

export interface DependenciasServidorTempoReal {
  /** `CRM_ORIGENS_PERMITIDAS`: o `Origin` do upgrade tem de ser uma delas. */
  origensPermitidas: readonly string[];
  /**
   * Verifica o token como o middleware REST (mesmo adaptador do Clerk) e resolve o perfil ATIVO no
   * CRM. `SEM_SESSAO` (inválido/expirado), `SEM_PERMISSAO` (sem perfil ativo) ou `INDISPONIVEL`.
   */
  autenticar(token: string): Promise<Resultado<{ usuarioId: Id; expiraEm: Date }>>;
  /** Relê no banco se o usuário continua ATIVO (a cada batimento). */
  perfilAtivo(usuarioId: Id): Promise<boolean>;
  /** Chave do limite por IP (o IP vem do `X-Forwarded-For` só de proxy confiável). */
  chaveDoIp(req: IncomingMessage): string;
  registro?: RegistroTempoReal;
  opcoes?: Partial<OpcoesTempoReal>;
}

interface Conexao {
  id: Id;
  ws: WebSocket;
  ip: string;
  usuarioId: Id | null;
  vivo: boolean;
  autenticando: boolean;
  timerAutenticacao: NodeJS.Timeout | null;
  timerExpiracao: NodeJS.Timeout | null;
  janelaInicio: number;
  mensagens: number;
}

const TEXTO_STATUS: Record<number, string> = {
  400: "Bad Request",
  403: "Forbidden",
  404: "Not Found",
  429: "Too Many Requests",
  503: "Service Unavailable",
};

function recusar(socket: Duplex, status: number): void {
  if (socket.writable) {
    socket.write(`HTTP/1.1 ${status} ${TEXTO_STATUS[status] ?? "Error"}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }
  socket.destroy();
}

/**
 * Canal em tempo real do CRM (D5), no mesmo servidor HTTP da API, em `/api/crm/v1/tempo-real`.
 *
 * Antes do upgrade: caminho exato, SEM query string (o token nunca vai na URL), sem subprotocolo
 * (outro lugar comum de token), `Origin` na lista `CRM_ORIGENS_PERMITIDAS`, limite por IP e total.
 * Depois: a primeira mensagem tem de ser `{tipo: "autenticar", token}` em até 5 s; o token é
 * verificado como no REST e exige perfil ATIVO; a conexão fecha quando o token expira, salvo se o
 * cliente mandar outro `autenticar` (mesmo usuário) antes. Batimento com ping/pong do protocolo e
 * releitura do perfil no banco. O cliente só pode `autenticar` e `ping`; o servidor só manda
 * `{tipo, id}`. Mensagem grande demais fecha com 1009.
 */
export class ServidorTempoReal implements TempoReal {
  private readonly wss: WebSocketServer;
  private readonly opcoes: OpcoesTempoReal;
  private readonly conexoes = new Set<Conexao>();
  private readonly porUsuario = new Map<Id, Set<Conexao>>();
  private readonly porIp = new Map<string, number>();
  private batimento: NodeJS.Timeout | null = null;
  private readonly origens: ReadonlySet<string>;

  constructor(private readonly deps: DependenciasServidorTempoReal) {
    this.opcoes = { ...PADRAO, ...deps.opcoes };
    this.origens = new Set(deps.origensPermitidas);
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: LIMITE_MENSAGEM_TEMPO_REAL_BYTES,
      perMessageDeflate: false,
      clientTracking: false,
    });
  }

  /** Liga o canal ao servidor HTTP da API e inicia o batimento. */
  anexar(servidor: Server): void {
    servidor.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => this.aoUpgrade(req, socket, head));
    if (!this.batimento) {
      this.batimento = setInterval(() => this.bater(), this.opcoes.batimentoMs);
      this.batimento.unref();
    }
  }

  /** `TempoReal.publicar` local: entrega às conexões deste processo. */
  async publicar(usuarioId: Id, mensagem: MensagemTempoReal): Promise<void> {
    this.entregar({ usuarioId, ...mensagem });
  }

  /** Sinal vindo do `LISTEN`: `aviso` vai às conexões do usuário; `desconectar` fecha todas elas. */
  entregar(sinal: Sinal): void {
    const conexoes = this.porUsuario.get(sinal.usuarioId);
    if (!conexoes) return;
    for (const c of [...conexoes]) {
      if (sinal.tipo === "desconectar") this.fechar(c, FECHA.SEM_PERMISSAO);
      else this.enviar(c, { tipo: "aviso", id: sinal.id });
    }
  }

  /** A escuta do PostgreSQL voltou: sinais podem ter se perdido; os clientes refazem as consultas. */
  ressincronizar(): void {
    for (const c of this.conexoes) if (c.usuarioId) this.enviar(c, { tipo: "ressincronizar", id: randomUUID() as Id });
  }

  /** Conexões autenticadas do usuário neste processo (diagnóstico e testes). */
  conexoesDe(usuarioId: Id): number {
    return this.porUsuario.get(usuarioId)?.size ?? 0;
  }

  /** Total de conexões abertas (autenticadas ou não). */
  total(): number {
    return this.conexoes.size;
  }

  async encerrar(): Promise<void> {
    if (this.batimento) clearInterval(this.batimento);
    this.batimento = null;
    for (const c of [...this.conexoes]) this.fechar(c, FECHA.ENCERRANDO);
    await new Promise<void>((fim) => this.wss.close(() => fim()));
  }

  private aoUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = req.url ?? "";
    const caminho = url.split(/[?#]/, 1)[0];
    if (caminho !== ROTA_TEMPO_REAL) return recusar(socket, 404);
    // Nada de query string nem fragmento: é onde um token na URL iria parar (e nos logs de proxy).
    if (url !== ROTA_TEMPO_REAL) return recusar(socket, 400);
    // Subprotocolo é outro lugar onde clientes costumam pôr token: o canal não usa nenhum.
    if (req.headers["sec-websocket-protocol"] !== undefined) return recusar(socket, 400);
    const origem = req.headers.origin;
    if (typeof origem !== "string" || !this.origens.has(origem)) return recusar(socket, 403);
    if (this.conexoes.size >= this.opcoes.maxConexoes) return recusar(socket, 503);
    const ip = this.deps.chaveDoIp(req);
    if ((this.porIp.get(ip) ?? 0) >= this.opcoes.maxPorIp) return recusar(socket, 429);
    // O `handleUpgrade` do `ws` chama o retorno de forma síncrona (sem `verifyClient`): a contagem
    // feita em `aoConectar` vale antes do próximo upgrade. Handshake inválido não conta vaga.
    this.wss.handleUpgrade(req, socket, head, (ws) => this.aoConectar(ws, ip));
  }

  private aoConectar(ws: WebSocket, ip: string): void {
    const c: Conexao = {
      id: randomUUID() as Id,
      ws,
      ip,
      usuarioId: null,
      vivo: true,
      autenticando: false,
      timerAutenticacao: null,
      timerExpiracao: null,
      janelaInicio: Date.now(),
      mensagens: 0,
    };
    this.conexoes.add(c);
    this.porIp.set(ip, (this.porIp.get(ip) ?? 0) + 1);
    c.timerAutenticacao = setTimeout(() => {
      if (!c.usuarioId) this.fechar(c, FECHA.SEM_AUTENTICACAO);
    }, this.opcoes.prazoAutenticacaoMs);
    ws.on("pong", () => {
      c.vivo = true;
    });
    ws.on("message", (dados: RawData, binario: boolean) => void this.aoMensagem(c, dados, binario));
    ws.on("close", () => this.remover(c));
    // Erros do protocolo (ex.: 1009 por tamanho) já fecham a conexão; aqui só evitamos o throw.
    ws.on("error", () => undefined);
  }

  private async aoMensagem(c: Conexao, dados: RawData, binario: boolean): Promise<void> {
    const agora = Date.now();
    if (agora - c.janelaInicio >= this.opcoes.janelaMensagensMs) {
      c.janelaInicio = agora;
      c.mensagens = 0;
    }
    c.mensagens += 1;
    if (c.mensagens > this.opcoes.maxMensagens) return this.fechar(c, FECHA.LIMITE);
    if (binario || c.autenticando) return this.fechar(c, FECHA.MENSAGEM_INVALIDA);

    let valor: unknown;
    try {
      valor = JSON.parse(Buffer.isBuffer(dados) ? dados.toString("utf8") : Buffer.concat(dados as Buffer[]).toString("utf8"));
    } catch {
      return this.fechar(c, FECHA.MENSAGEM_INVALIDA);
    }
    const msg = mensagemClienteTempoReal.safeParse(valor);
    if (!msg.success) return this.fechar(c, FECHA.MENSAGEM_INVALIDA);

    if (msg.data.tipo === "ping") {
      // Antes de autenticar, só `autenticar` vale.
      if (!c.usuarioId) return this.fechar(c, FECHA.MENSAGEM_INVALIDA);
      return this.enviar(c, { tipo: "pong", id: c.id });
    }
    await this.autenticar(c, msg.data.token);
  }

  private async autenticar(c: Conexao, token: string): Promise<void> {
    c.autenticando = true;
    let r: Awaited<ReturnType<DependenciasServidorTempoReal["autenticar"]>>;
    try {
      r = await this.deps.autenticar(token);
    } catch {
      r = { ok: false, erro: { codigo: "INDISPONIVEL", mensagem: "Indisponível." } };
    } finally {
      c.autenticando = false;
    }
    if (!this.conexoes.has(c)) return;
    if (!r.ok) {
      const codigo =
        r.erro.codigo === "SEM_PERMISSAO" ? FECHA.SEM_PERMISSAO : r.erro.codigo === "INDISPONIVEL" ? FECHA.INDISPONIVEL : FECHA.SESSAO_INVALIDA;
      this.deps.registro?.warn({ conexaoId: c.id, codigo }, "tempo real: autenticação recusada");
      return this.fechar(c, codigo);
    }
    const { usuarioId, expiraEm } = r.valor;
    // Renovar o token não troca de usuário.
    if (c.usuarioId && c.usuarioId !== usuarioId) return this.fechar(c, FECHA.SEM_PERMISSAO);
    // Sem expiração válida a conexão ficaria eterna: fecha (fail-closed), mesmo que o tipo proíba.
    if (!(expiraEm instanceof Date) || !Number.isFinite(expiraEm.getTime()) || expiraEm.getTime() <= Date.now()) {
      return this.fechar(c, FECHA.SESSAO_INVALIDA);
    }

    if (c.timerExpiracao) clearTimeout(c.timerExpiracao);
    c.timerExpiracao = setTimeout(
      () => this.fechar(c, FECHA.SESSAO_INVALIDA),
      Math.min(MAIOR_ATRASO, expiraEm.getTime() - Date.now()),
    );
    if (!c.usuarioId) {
      if (c.timerAutenticacao) clearTimeout(c.timerAutenticacao);
      c.timerAutenticacao = null;
      c.usuarioId = usuarioId;
      const doUsuario = this.porUsuario.get(usuarioId) ?? new Set<Conexao>();
      doUsuario.add(c);
      this.porUsuario.set(usuarioId, doUsuario);
    }
    this.enviar(c, { tipo: "autenticado", id: c.id });
  }

  private bater(): void {
    for (const c of [...this.conexoes]) {
      if (!c.vivo) {
        c.ws.terminate();
        this.remover(c);
        continue;
      }
      c.vivo = false;
      try {
        c.ws.ping();
      } catch {
        // A conexão já está fechando; o `close` limpa.
      }
      const usuarioId = c.usuarioId;
      if (!usuarioId) continue;
      // Defesa extra além do `desconectar`: o perfil é relido no banco a cada batimento.
      this.deps
        .perfilAtivo(usuarioId)
        .then((ativo) => {
          if (!ativo) this.fechar(c, FECHA.SEM_PERMISSAO);
        })
        .catch(() => this.deps.registro?.warn({ conexaoId: c.id, codigo: "RELEITURA_FALHOU" }, "tempo real: perfil não relido"));
    }
  }

  private enviar(c: Conexao, mensagem: MensagemServidorTempoReal): void {
    if (c.ws.readyState !== c.ws.OPEN) return;
    // Só tipo e id: nada mais sai por este canal.
    c.ws.send(JSON.stringify({ tipo: mensagem.tipo, id: mensagem.id }));
  }

  private fechar(c: Conexao, codigo: number): void {
    if (c.ws.readyState === c.ws.OPEN || c.ws.readyState === c.ws.CONNECTING) c.ws.close(codigo);
    // Se o cliente não completar o fechamento, cai no próximo batimento (sem pong).
    this.remover(c);
  }

  private remover(c: Conexao): void {
    if (!this.conexoes.delete(c)) return;
    if (c.timerAutenticacao) clearTimeout(c.timerAutenticacao);
    if (c.timerExpiracao) clearTimeout(c.timerExpiracao);
    const restantes = (this.porIp.get(c.ip) ?? 1) - 1;
    if (restantes <= 0) this.porIp.delete(c.ip);
    else this.porIp.set(c.ip, restantes);
    if (c.usuarioId) {
      const doUsuario = this.porUsuario.get(c.usuarioId);
      doUsuario?.delete(c);
      if (doUsuario && doUsuario.size === 0) this.porUsuario.delete(c.usuarioId);
    }
  }
}
