import type { SocketTempoReal } from "../src/tempo-real/canal";

/** WebSocket simulado: guarda a URL e o que o cliente enviou; o teste dispara abrir/mensagem/fechar. */
export class SocketFalso implements SocketTempoReal {
  static criados: SocketFalso[] = [];
  static ultimo(): SocketFalso {
    const s = SocketFalso.criados.at(-1);
    if (!s) throw new Error("nenhum socket criado");
    return s;
  }

  readonly enviados: unknown[] = [];
  readyState = 0;
  fechadoPeloCliente = false;
  onopen: (() => void) | null = null;
  onmessage: ((evento: { data: unknown }) => void) | null = null;
  onclose: ((evento: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    SocketFalso.criados.push(this);
  }

  send(dados: string): void {
    this.enviados.push(JSON.parse(dados));
  }

  close(): void {
    this.fechadoPeloCliente = true;
    this.readyState = 3;
  }

  // --- lado do "servidor" no teste ---
  abrir(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  receber(mensagem: { tipo: string; id: string }): void {
    this.onmessage?.({ data: JSON.stringify(mensagem) });
  }
  fechar(codigo: number): void {
    this.readyState = 3;
    this.onclose?.({ code: codigo });
  }
}

/** JWT sintético (sem assinatura válida): só o `exp` importa para o cliente. */
export function tokenFalso(expiraEmSegundos: number, marca = "a"): string {
  const b64 = (v: unknown) => btoa(JSON.stringify(v)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "none" })}.${b64({ exp: expiraEmSegundos, sid: marca })}.assinatura`;
}

export const ID_CONEXAO = "99999999-9999-4999-8999-999999999999";
export const ID_AVISO = "88888888-8888-4888-8888-888888888888";
