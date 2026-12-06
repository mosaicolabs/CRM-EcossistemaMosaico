import { FECHAMENTOS_TEMPO_REAL as FECHA, ROTA_TEMPO_REAL, mensagemServidorTempoReal } from "@mosaico-crm/contracts";

/**
 * Cliente do canal de tempo real (D5, `/api/crm/v1/tempo-real`).
 *
 * Regras do protocolo (Tarefa H):
 * - o token do Clerk vai SÓ na primeira mensagem (`autenticar`), nunca na URL nem em subprotocolo;
 * - o token de sessão do Clerk dura ~60 s: o cliente manda outro `autenticar` antes de expirar;
 * - o servidor só manda `{tipo, id}`: a tela refaz as consultas REST a cada sinal;
 * - o NOTIFY não é durável: ao (re)conectar, a tela refaz as consultas (`conectado`);
 * - reconexão com espera crescente, variação aleatória e teto; para em 4403 e, em 4401, só volta
 *   com um token novo;
 * - o servidor aceita 20 mensagens / 10 s: o ping do app é esparso (um a cada 50 s).
 */

/** O que a tela precisa saber. Nenhum evento carrega dado: só "há novidade". */
export type EventoCanal = "conectado" | "aviso" | "ressincronizar" | "desconectado" | "parado";

/** O pedaço do `WebSocket` do navegador que o canal usa (permite simular nos testes). */
export interface SocketTempoReal {
  readonly readyState: number;
  send(dados: string): void;
  close(codigo?: number): void;
  onopen: (() => void) | null;
  onmessage: ((evento: { data: unknown }) => void) | null;
  onclose: ((evento: { code: number }) => void) | null;
  onerror: (() => void) | null;
}

export interface OpcoesCanal {
  /** `ws(s)://host/api/crm/v1/tempo-real`, sem query string. */
  url: string;
  /** Token do Clerk; `forcar` pede um token novo ao servidor do Clerk (sem cache). `null`: sem sessão. */
  obterToken: (forcar: boolean) => Promise<string | null>;
  criarSocket: (url: string) => SocketTempoReal;
  aoEvento: (evento: EventoCanal) => void;
  /** Só para testes (padrão: `Math.random`). */
  aleatorio?: () => number;
}

const ABERTO = 1;
const ESPERA_BASE_MS = 1000;
const ESPERA_TETO_MS = 30_000;
const PING_MS = 50_000;
const PRAZO_PONG_MS = 15_000;
/** Renovar o token este tanto antes de ele expirar. */
const ANTECEDENCIA_RENOVACAO_MS = 15_000;
const RENOVACAO_MINIMA_MS = 5000;
/** Sem `exp` legível no token: renovar neste intervalo (abaixo dos ~60 s do Clerk). */
const RENOVACAO_PADRAO_MS = 40_000;

/** URL do canal a partir da URL da API (`http` → `ws`, `https` → `wss`). Nunca leva token. */
export function urlTempoReal(urlApi: string): string {
  const url = new URL(urlApi);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = ROTA_TEMPO_REAL;
  url.search = "";
  url.hash = "";
  return url.toString();
}

/** Espera da tentativa `n` (0, 1, 2…): dobra a cada vez até o teto, com variação de 50% a 100%. */
export function esperaDeReconexao(tentativa: number, aleatorio: () => number = Math.random): number {
  const teto = Math.min(ESPERA_TETO_MS, ESPERA_BASE_MS * 2 ** Math.min(tentativa, 10));
  return Math.round(teto * (0.5 + aleatorio() * 0.5));
}

/** Instante de expiração (ms) lido do JWT, sem verificar a assinatura (quem verifica é a API). */
function expiraEm(token: string): number | null {
  try {
    const parte = token.split(".")[1];
    if (!parte) return null;
    const json = atob(parte.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export class CanalTempoReal {
  private socket: SocketTempoReal | null = null;
  private ativo = false;
  private tentativas = 0;
  private forcarToken = false;
  private autenticado = false;
  private renovando = false;
  private token: string | null = null;
  private timerReconexao: ReturnType<typeof setTimeout> | null = null;
  private timerRenovacao: ReturnType<typeof setTimeout> | null = null;
  private timerPing: ReturnType<typeof setInterval> | null = null;
  private timerPong: ReturnType<typeof setTimeout> | null = null;
  private readonly aleatorio: () => number;

  constructor(private readonly opcoes: OpcoesCanal) {
    this.aleatorio = opcoes.aleatorio ?? Math.random;
  }

  iniciar(): void {
    if (this.ativo) return;
    this.ativo = true;
    this.tentativas = 0;
    void this.conectar();
  }

  /** Encerra o canal (sair, desmontar). Não reconecta. */
  parar(): void {
    const estavaAtivo = this.ativo;
    this.ativo = false;
    this.limparTimers();
    this.descartarSocket();
    if (estavaAtivo) this.opcoes.aoEvento("parado");
  }

  private async conectar(): Promise<void> {
    this.timerReconexao = null;
    let token: string | null;
    try {
      token = await this.opcoes.obterToken(this.forcarToken);
    } catch {
      token = null;
      // Falha ao falar com o Clerk (rede): tenta de novo mais tarde.
      if (this.ativo) return this.agendarReconexao();
    }
    this.forcarToken = false;
    if (!this.ativo) return;
    // Sem sessão: não há o que fazer até a tela ter uma sessão nova (o provedor reinicia o canal).
    if (!token) return this.parar();
    this.token = token;
    this.autenticado = false;
    this.renovando = false;

    const socket = this.opcoes.criarSocket(this.opcoes.url);
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket || !this.token) return;
      socket.send(JSON.stringify({ tipo: "autenticar", token: this.token }));
    };
    socket.onmessage = (evento) => {
      if (this.socket === socket) this.aoMensagem(evento.data);
    };
    socket.onclose = (evento) => {
      if (this.socket === socket) this.aoFechar(evento.code);
    };
    socket.onerror = () => undefined;
  }

  private aoMensagem(dados: unknown): void {
    if (typeof dados !== "string") return;
    let valor: unknown;
    try {
      valor = JSON.parse(dados);
    } catch {
      return;
    }
    const msg = mensagemServidorTempoReal.safeParse(valor);
    if (!msg.success) return;
    switch (msg.data.tipo) {
      case "autenticado":
        this.renovando = false;
        if (!this.autenticado) {
          this.autenticado = true;
          this.tentativas = 0;
          this.iniciarPing();
          // Conexão nova (ou de volta): os sinais perdidos no meio tempo são cobertos refazendo as consultas.
          this.opcoes.aoEvento("conectado");
        }
        this.agendarRenovacao();
        return;
      case "aviso":
        this.opcoes.aoEvento("aviso");
        return;
      case "ressincronizar":
        this.opcoes.aoEvento("ressincronizar");
        return;
      case "pong":
        if (this.timerPong) clearTimeout(this.timerPong);
        this.timerPong = null;
        return;
    }
  }

  private aoFechar(codigo: number): void {
    this.limparTimers();
    this.socket = null;
    this.autenticado = false;
    if (!this.ativo) return;
    this.opcoes.aoEvento("desconectado");
    // Sem perfil ativo no CRM: tentar de novo não resolve.
    if (codigo === FECHA.SEM_PERMISSAO) return this.parar();
    // Sessão recusada: só volta com um token novo do Clerk (sem cache).
    if (codigo === FECHA.SESSAO_INVALIDA) this.forcarToken = true;
    this.agendarReconexao();
  }

  private agendarReconexao(): void {
    if (this.timerReconexao) return;
    const espera = esperaDeReconexao(this.tentativas, this.aleatorio);
    this.tentativas += 1;
    this.timerReconexao = setTimeout(() => void this.conectar(), espera);
  }

  private agendarRenovacao(): void {
    if (this.timerRenovacao) clearTimeout(this.timerRenovacao);
    const exp = this.token ? expiraEm(this.token) : null;
    const atraso = exp === null ? RENOVACAO_PADRAO_MS : Math.max(RENOVACAO_MINIMA_MS, exp - Date.now() - ANTECEDENCIA_RENOVACAO_MS);
    this.timerRenovacao = setTimeout(() => void this.renovar(), atraso);
  }

  /** Manda um `autenticar` novo na mesma conexão, antes de o token atual expirar. */
  private async renovar(): Promise<void> {
    this.timerRenovacao = null;
    const socket = this.socket;
    if (!socket || socket.readyState !== ABERTO) return;
    let token: string | null = null;
    try {
      token = await this.opcoes.obterToken(false);
      // O Clerk pode devolver o token do cache perto de expirar: pede um novo.
      const exp = token ? expiraEm(token) : null;
      if (token && exp !== null && exp - Date.now() < ANTECEDENCIA_RENOVACAO_MS + RENOVACAO_MINIMA_MS) {
        token = await this.opcoes.obterToken(true);
      }
    } catch {
      token = null;
    }
    if (this.socket !== socket || socket.readyState !== ABERTO) return;
    if (!token) {
      // Sem token novo, a conexão vai fechar com 4401 no vencimento; reconecta pedindo token novo.
      this.agendarRenovacao();
      return;
    }
    this.token = token;
    this.renovando = true;
    socket.send(JSON.stringify({ tipo: "autenticar", token }));
  }

  private iniciarPing(): void {
    if (this.timerPing) clearInterval(this.timerPing);
    this.timerPing = setInterval(() => {
      const socket = this.socket;
      // Durante a reautenticação o servidor fecha a conexão se chegar outra mensagem.
      if (!socket || socket.readyState !== ABERTO || this.renovando || this.timerPong) return;
      socket.send(JSON.stringify({ tipo: "ping" }));
      this.timerPong = setTimeout(() => {
        this.timerPong = null;
        // Conexão morta sem aviso (rede caiu, notebook dormiu): fecha e reconecta.
        this.descartarSocket();
        this.aoFechar(1006);
      }, PRAZO_PONG_MS);
    }, PING_MS);
  }

  private descartarSocket(): void {
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close(1000);
    } catch {
      // já fechado
    }
  }

  private limparTimers(): void {
    for (const t of [this.timerReconexao, this.timerRenovacao, this.timerPong]) if (t) clearTimeout(t);
    if (this.timerPing) clearInterval(this.timerPing);
    this.timerReconexao = this.timerRenovacao = this.timerPong = this.timerPing = null;
  }
}

/** Adapta o `WebSocket` do navegador. Sem subprotocolo: o servidor recusa (é onde se costuma pôr token). */
export function criarSocketDoNavegador(url: string): SocketTempoReal {
  const ws = new WebSocket(url);
  const socket: SocketTempoReal = {
    get readyState() {
      return ws.readyState;
    },
    send: (dados) => ws.send(dados),
    close: (codigo) => ws.close(codigo),
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  };
  ws.onopen = () => socket.onopen?.();
  ws.onmessage = (e: MessageEvent) => socket.onmessage?.({ data: e.data });
  ws.onclose = (e: CloseEvent) => socket.onclose?.({ code: e.code });
  ws.onerror = () => socket.onerror?.();
  return socket;
}
