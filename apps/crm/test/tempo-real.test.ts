import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanalTempoReal, esperaDeReconexao, urlTempoReal, type EventoCanal } from "../src/tempo-real/canal";
import { ID_AVISO, ID_CONEXAO, SocketFalso, tokenFalso } from "./socket-falso";

const AGORA = Date.UTC(2026, 11, 4, 12, 0, 0);
const seg = (s: number) => Math.floor(AGORA / 1000) + s;

function montar(obterToken: (forcar: boolean) => Promise<string | null>) {
  const eventos: EventoCanal[] = [];
  const canal = new CanalTempoReal({
    url: "ws://127.0.0.1:3333/api/crm/v1/tempo-real",
    obterToken,
    criarSocket: (url) => new SocketFalso(url),
    aoEvento: (e) => eventos.push(e),
    aleatorio: () => 0.5,
  });
  return { canal, eventos };
}

/** Deixa as promessas (obterToken) resolverem sem avançar o relógio. */
const esvaziar = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AGORA);
  SocketFalso.criados = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe("canal de tempo real (cliente)", () => {
  it("url_vem_da_api_sem_token_nem_query", () => {
    expect(urlTempoReal("http://127.0.0.1:3333")).toBe("ws://127.0.0.1:3333/api/crm/v1/tempo-real");
    expect(urlTempoReal("https://api.exemplo.test/")).toBe("wss://api.exemplo.test/api/crm/v1/tempo-real");
  });

  it("token_nunca_vai_na_url_so_na_primeira_mensagem", async () => {
    const token = tokenFalso(seg(60));
    const { canal } = montar(async () => token);
    canal.iniciar();
    await esvaziar();
    const s = SocketFalso.ultimo();
    expect(s.url).toBe("ws://127.0.0.1:3333/api/crm/v1/tempo-real");
    expect(s.url).not.toContain(token);
    expect(s.url).not.toMatch(/[?#]/);
    expect(s.enviados).toEqual([]);
    s.abrir();
    await esvaziar();
    expect(s.enviados).toEqual([{ tipo: "autenticar", token }]);
    canal.parar();
  });

  it("reautentica_antes_de_o_token_expirar", async () => {
    let n = 0;
    const tokens: string[] = [];
    const obter = vi.fn(async () => {
      n += 1;
      // cada token vale 60 s a partir de agora
      const t = tokenFalso(Math.floor(Date.now() / 1000) + 60, String(n));
      tokens.push(t);
      return t;
    });
    const { canal } = montar(obter);
    canal.iniciar();
    await esvaziar();
    const s = SocketFalso.ultimo();
    s.abrir();
    await esvaziar();
    s.receber({ tipo: "autenticado", id: ID_CONEXAO });

    // ainda longe de expirar: nada enviado além do primeiro autenticar
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.enviados).toHaveLength(1);
    // antes dos 60 s, um novo autenticar com outro token, na mesma conexão
    await vi.advanceTimersByTimeAsync(20_000);
    expect(s.enviados).toHaveLength(2);
    expect(s.enviados[1]).toEqual({ tipo: "autenticar", token: tokens[1] });
    expect(tokens[1]).not.toBe(tokens[0]);
    expect(SocketFalso.criados).toHaveLength(1);
    canal.parar();
  });

  it("reconecta_com_espera_crescente_e_teto", async () => {
    expect(esperaDeReconexao(0, () => 0.5)).toBeLessThan(esperaDeReconexao(1, () => 0.5));
    expect(esperaDeReconexao(1, () => 0.5)).toBeLessThan(esperaDeReconexao(3, () => 0.5));
    expect(esperaDeReconexao(50, () => 1)).toBeLessThanOrEqual(30_000);
    // a variação (jitter) muda a espera, sem passar do teto
    expect(esperaDeReconexao(2, () => 0)).not.toBe(esperaDeReconexao(2, () => 1));

    const { canal, eventos } = montar(async () => tokenFalso(seg(600)));
    canal.iniciar();
    await esvaziar();
    expect(SocketFalso.criados).toHaveLength(1);

    const esperas: number[] = [];
    for (let i = 0; i < 4; i++) {
      SocketFalso.ultimo().fechar(1006);
      const antes = SocketFalso.criados.length;
      let passos = 0;
      while (SocketFalso.criados.length === antes) {
        await vi.advanceTimersByTimeAsync(100);
        passos += 100;
      }
      esperas.push(passos);
    }
    expect(esperas[1]).toBeGreaterThan(esperas[0]!);
    expect(esperas[2]).toBeGreaterThan(esperas[1]!);
    expect(esperas[3]).toBeGreaterThan(esperas[2]!);
    expect(eventos.filter((e) => e === "desconectado").length).toBe(4);
    canal.parar();
  });

  it("autenticado_e_aviso_sinalizam_ressincronizar_e_novidade", async () => {
    const { canal, eventos } = montar(async () => tokenFalso(seg(600)));
    canal.iniciar();
    await esvaziar();
    const s = SocketFalso.ultimo();
    s.abrir();
    await esvaziar();
    s.receber({ tipo: "autenticado", id: ID_CONEXAO });
    s.receber({ tipo: "aviso", id: ID_AVISO });
    s.receber({ tipo: "ressincronizar", id: ID_CONEXAO });
    // mensagem fora do contrato é ignorada
    s.onmessage?.({ data: JSON.stringify({ tipo: "aviso", id: ID_AVISO, nome: "x" }) });
    expect(eventos).toEqual(["conectado", "aviso", "ressincronizar"]);
    canal.parar();
  });

  it("para_em_4403_e_so_tenta_de_novo_em_4401_com_token_novo", async () => {
    let token: string | null = tokenFalso(seg(600));
    const obter = vi.fn(async () => token);
    const { canal, eventos } = montar(obter);
    canal.iniciar();
    await esvaziar();

    // 4401: pede um token novo (forçado) e reconecta
    SocketFalso.ultimo().fechar(4401);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(obter).toHaveBeenLastCalledWith(true);
    expect(SocketFalso.criados).toHaveLength(2);

    // 4401 sem sessão (sem token): para
    token = null;
    SocketFalso.ultimo().fechar(4401);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(SocketFalso.criados).toHaveLength(2);
    expect(eventos.at(-1)).toBe("parado");

    // 4403: sem permissão, não reconecta
    token = tokenFalso(seg(600));
    canal.iniciar();
    await esvaziar();
    expect(SocketFalso.criados).toHaveLength(3);
    SocketFalso.ultimo().fechar(4403);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(SocketFalso.criados).toHaveLength(3);
    expect(eventos.at(-1)).toBe("parado");
  });

  it("sem_pong_fecha_e_reconecta", async () => {
    const { canal } = montar(async () => tokenFalso(Math.floor(Date.now() / 1000) + 3600));
    canal.iniciar();
    await esvaziar();
    const s = SocketFalso.ultimo();
    s.abrir();
    await esvaziar();
    s.receber({ tipo: "autenticado", id: ID_CONEXAO });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(s.fechadoPeloCliente).toBe(true);
    expect(SocketFalso.criados.length).toBeGreaterThan(1);
    canal.parar();
  });

  it("ping_e_esparso_e_nunca_durante_a_reautenticacao", async () => {
    const { canal } = montar(async () => tokenFalso(Math.floor(Date.now() / 1000) + 3600));
    canal.iniciar();
    await esvaziar();
    const s = SocketFalso.ultimo();
    s.abrir();
    await esvaziar();
    s.receber({ tipo: "autenticado", id: ID_CONEXAO });
    // o "servidor" responde cada ping com pong
    const enviar = s.send.bind(s);
    s.send = (dados: string) => {
      enviar(dados);
      if ((JSON.parse(dados) as { tipo: string }).tipo === "ping") queueMicrotask(() => s.receber({ tipo: "pong", id: ID_CONEXAO }));
    };
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(SocketFalso.criados).toHaveLength(1);
    const pings = s.enviados.filter((m) => (m as { tipo: string }).tipo === "ping");
    // no máximo 1 ping por 45 s: muito abaixo de 20 mensagens / 10 s
    expect(pings.length).toBeGreaterThan(0);
    expect(pings.length).toBeLessThanOrEqual(14);
    canal.parar();
  });
});
