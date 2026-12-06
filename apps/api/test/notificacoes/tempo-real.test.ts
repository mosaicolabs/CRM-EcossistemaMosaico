import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { falha, novoId, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { FECHAMENTOS_TEMPO_REAL as FECHA, ROTA_TEMPO_REAL, mensagemServidorTempoReal } from "@mosaico-crm/contracts";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { ServidorTempoReal, type OpcoesTempoReal } from "../../src/modules/notificacoes/index.js";

const ORIGEM = "https://crm.exemplo.test";

interface Ambiente {
  servidor: Server;
  tempoReal: ServidorTempoReal;
  url: string;
  tokens: Map<string, Resultado<{ usuarioId: Id; expiraEm: Date | null }>>;
  ativos: Set<Id>;
}

const abertos: Ambiente[] = [];
const clientes: WebSocket[] = [];

afterEach(async () => {
  for (const c of clientes.splice(0)) c.terminate();
  for (const a of abertos.splice(0)) {
    await a.tempoReal.encerrar();
    await new Promise<void>((fim) => a.servidor.close(() => fim()));
  }
});

async function subir(opcoes: Partial<OpcoesTempoReal> = {}): Promise<Ambiente> {
  const servidor = createServer((_req, res) => {
    res.statusCode = 404;
    res.end();
  });
  const tokens = new Map<string, Resultado<{ usuarioId: Id; expiraEm: Date | null }>>();
  const ativos = new Set<Id>();
  const tempoReal = new ServidorTempoReal({
    origensPermitidas: [ORIGEM],
    chaveDoIp: (req) => req.socket.remoteAddress ?? "?",
    autenticar: async (token) => (tokens.get(token) as never) ?? falha("SEM_SESSAO", "Sessão inválida."),
    perfilAtivo: async (id) => ativos.has(id),
    opcoes: { prazoAutenticacaoMs: 300, batimentoMs: 60_000, ...opcoes },
  });
  tempoReal.anexar(servidor);
  await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", () => pronto()));
  const { port } = servidor.address() as AddressInfo;
  const amb = { servidor, tempoReal, url: `ws://127.0.0.1:${port}`, tokens, ativos };
  abertos.push(amb);
  return amb;
}

/** Usuário ativo com token válido. */
function usuarioComToken(amb: Ambiente, expiraEm: Date | null = new Date(Date.now() + 3_600_000)): { id: Id; token: string } {
  const id = novoId();
  const token = `tok_${id}`;
  amb.tokens.set(token, ok({ usuarioId: id, expiraEm }));
  amb.ativos.add(id);
  return { id, token };
}

function conectar(amb: Ambiente, caminho = ROTA_TEMPO_REAL, cabecalhos: Record<string, string> = { Origin: ORIGEM }, protocolos?: string[]) {
  const ws = new WebSocket(`${amb.url}${caminho}`, protocolos, { headers: cabecalhos });
  clientes.push(ws);
  const mensagens: unknown[] = [];
  ws.on("message", (d) => mensagens.push(JSON.parse(d.toString())));
  ws.on("error", () => undefined);
  const recusa = new Promise<number>((fim) => ws.on("unexpected-response", (_req, res) => fim(res.statusCode ?? 0)));
  const fechou = new Promise<number>((fim) => ws.on("close", (codigo) => fim(codigo)));
  const abriu = new Promise<void>((fim) => ws.on("open", () => fim()));
  return { ws, mensagens, recusa, fechou, abriu };
}

const esperar = (ms: number) => new Promise((fim) => setTimeout(fim, ms));
async function ate(cond: () => boolean, ms = 2000): Promise<void> {
  const fim = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fim) throw new Error("condição não atingida");
    await esperar(10);
  }
}

async function autenticado(amb: Ambiente, token: string) {
  const c = conectar(amb);
  await c.abriu;
  c.ws.send(JSON.stringify({ tipo: "autenticar", token }));
  await ate(() => c.mensagens.length > 0);
  expect(c.mensagens[0]).toMatchObject({ tipo: "autenticado" });
  return c;
}

describe("notificacoes.tempo-real (D5)", () => {
  it("websocket_recusa_token_na_url", async () => {
    const amb = await subir();
    const { token } = usuarioComToken(amb);
    expect(await conectar(amb, `${ROTA_TEMPO_REAL}?token=${token}`).recusa).toBe(400);
    expect(await conectar(amb, `${ROTA_TEMPO_REAL}?x=1`).recusa).toBe(400);
    expect(await conectar(amb, `${ROTA_TEMPO_REAL}/${token}`).recusa).toBe(404);
    // Subprotocolo (outro lugar comum para o token) também é recusado.
    expect(await conectar(amb, ROTA_TEMPO_REAL, { Origin: ORIGEM }, [token]).recusa).toBe(400);
    expect(amb.tempoReal.total()).toBe(0);
  });

  it("websocket_origem_fora_da_lista_recusada", async () => {
    const amb = await subir();
    expect(await conectar(amb, ROTA_TEMPO_REAL, { Origin: "https://malicioso.exemplo.test" }).recusa).toBe(403);
    expect(await conectar(amb, ROTA_TEMPO_REAL, {}).recusa).toBe(403);
    expect(await conectar(amb, ROTA_TEMPO_REAL, { Origin: `${ORIGEM}.malicioso.test` }).recusa).toBe(403);
  });

  it("websocket_sem_autenticacao_fecha_no_prazo", async () => {
    const amb = await subir({ prazoAutenticacaoMs: 150 });
    const c = conectar(amb);
    await c.abriu;
    const inicio = Date.now();
    expect(await c.fechou).toBe(FECHA.SEM_AUTENTICACAO);
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(100);
    expect(c.mensagens).toEqual([]);
    // `ping` antes de autenticar não conta como autenticação: fecha.
    const p = conectar(amb);
    await p.abriu;
    p.ws.send(JSON.stringify({ tipo: "ping" }));
    expect(await p.fechou).toBe(FECHA.MENSAGEM_INVALIDA);
  });

  it("token_invalido_ou_sem_perfil_fecha", async () => {
    const amb = await subir();
    const invalido = conectar(amb);
    await invalido.abriu;
    invalido.ws.send(JSON.stringify({ tipo: "autenticar", token: "nao-existe" }));
    expect(await invalido.fechou).toBe(FECHA.SESSAO_INVALIDA);

    amb.tokens.set("sem-perfil", falha("SEM_PERMISSAO", "Sem permissão."));
    const semPerfil = conectar(amb);
    await semPerfil.abriu;
    semPerfil.ws.send(JSON.stringify({ tipo: "autenticar", token: "sem-perfil" }));
    expect(await semPerfil.fechou).toBe(FECHA.SEM_PERMISSAO);

    amb.tokens.set("fora", falha("INDISPONIVEL", "Fora."));
    const fora = conectar(amb);
    await fora.abriu;
    fora.ws.send(JSON.stringify({ tipo: "autenticar", token: "fora" }));
    expect(await fora.fechou).toBe(FECHA.INDISPONIVEL);
  });

  it("autenticar_sem_expiracao_fecha", async () => {
    const amb = await subir();
    const u = usuarioComToken(amb, null);
    const c = conectar(amb);
    await c.abriu;
    c.ws.send(JSON.stringify({ tipo: "autenticar", token: u.token }));
    expect(await c.fechou).toBe(FECHA.SESSAO_INVALIDA);
  });

  it("token_expirado_fecha_e_renovacao_mantem", async () => {
    const amb = await subir();
    const u = usuarioComToken(amb, new Date(Date.now() + 250));
    const c = await autenticado(amb, u.token);
    // Renova antes de expirar (mesmo usuário): continua aberta.
    const renovado = `${u.token}_2`;
    amb.tokens.set(renovado, ok({ usuarioId: u.id, expiraEm: new Date(Date.now() + 600) }));
    c.ws.send(JSON.stringify({ tipo: "autenticar", token: renovado }));
    await esperar(400);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    // Sem nova renovação, fecha quando o token expira.
    expect(await c.fechou).toBe(FECHA.SESSAO_INVALIDA);

    // Renovar com token de OUTRO usuário fecha.
    const v = usuarioComToken(amb);
    const w2 = usuarioComToken(amb);
    const d = await autenticado(amb, v.token);
    d.ws.send(JSON.stringify({ tipo: "autenticar", token: w2.token }));
    expect(await d.fechou).toBe(FECHA.SEM_PERMISSAO);

    // Token já expirado na primeira mensagem.
    const x = usuarioComToken(amb, new Date(Date.now() - 1000));
    const e = conectar(amb);
    await e.abriu;
    e.ws.send(JSON.stringify({ tipo: "autenticar", token: x.token }));
    expect(await e.fechou).toBe(FECHA.SESSAO_INVALIDA);
  });

  it("mensagem_tempo_real_sem_dado_pessoal", async () => {
    const amb = await subir();
    const u = usuarioComToken(amb);
    const c = await autenticado(amb, u.token);
    const avisoId = novoId();
    amb.tempoReal.entregar({ usuarioId: u.id, tipo: "aviso", id: avisoId });
    // De outro usuário: não chega.
    amb.tempoReal.entregar({ usuarioId: novoId(), tipo: "aviso", id: novoId() });
    c.ws.send(JSON.stringify({ tipo: "ping" }));
    await ate(() => c.mensagens.length >= 3);
    amb.tempoReal.ressincronizar();
    await ate(() => c.mensagens.length >= 4);
    await esperar(50);

    expect(c.mensagens.map((m) => (m as { tipo: string }).tipo)).toEqual(["autenticado", "aviso", "pong", "ressincronizar"]);
    expect(c.mensagens[1]).toEqual({ tipo: "aviso", id: avisoId });
    for (const m of c.mensagens) {
      // Estrito: só `tipo` e `id` (UUID). Nada de nome, contato ou texto.
      expect(mensagemServidorTempoReal.safeParse(m).success).toBe(true);
      expect(Object.keys(m as object).sort()).toEqual(["id", "tipo"]);
    }
  });

  it("canal_nao_aceita_comandos_nem_mensagens_grandes", async () => {
    const amb = await subir();
    const u = usuarioComToken(amb);
    const cmd = await autenticado(amb, u.token);
    cmd.ws.send(JSON.stringify({ tipo: "inscrever", usuarioId: novoId() }));
    expect(await cmd.fechou).toBe(FECHA.MENSAGEM_INVALIDA);

    const bin = await autenticado(amb, u.token);
    bin.ws.send(Buffer.from([1, 2, 3]));
    expect(await bin.fechou).toBe(FECHA.MENSAGEM_INVALIDA);

    const grande = conectar(amb);
    await grande.abriu;
    grande.ws.send(JSON.stringify({ tipo: "autenticar", token: "x".repeat(20_000) }));
    expect(await grande.fechou).toBe(FECHA.GRANDE_DEMAIS);
  });

  it("desativar_usuario_fecha_conexoes", async () => {
    const amb = await subir();
    const u = usuarioComToken(amb);
    const outro = usuarioComToken(amb);
    const a = await autenticado(amb, u.token);
    const b = await autenticado(amb, u.token);
    const c = await autenticado(amb, outro.token);
    expect(amb.tempoReal.conexoesDe(u.id)).toBe(2);

    amb.tempoReal.entregar({ usuarioId: u.id, tipo: "desconectar", id: u.id });

    expect(await a.fechou).toBe(FECHA.SEM_PERMISSAO);
    expect(await b.fechou).toBe(FECHA.SEM_PERMISSAO);
    expect(amb.tempoReal.conexoesDe(u.id)).toBe(0);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("batimento_reler_perfil_inativo_fecha", async () => {
    const amb = await subir({ batimentoMs: 100 });
    const u = usuarioComToken(amb);
    const c = await autenticado(amb, u.token);
    await esperar(250);
    expect(c.ws.readyState).toBe(WebSocket.OPEN); // o cliente `ws` responde aos pings
    amb.ativos.delete(u.id);
    expect(await c.fechou).toBe(FECHA.SEM_PERMISSAO);
  });

  it("limite_de_conexoes_por_ip", async () => {
    const amb = await subir({ maxPorIp: 2 });
    const a = conectar(amb);
    const b = conectar(amb);
    await Promise.all([a.abriu, b.abriu]);
    expect(await conectar(amb).recusa).toBe(429);
    a.ws.close();
    await a.fechou;
    await ate(() => amb.tempoReal.total() === 1);
    const d = conectar(amb);
    await d.abriu;
  });

  it("mensagens_demais_fecham", async () => {
    const amb = await subir({ maxMensagens: 3, janelaMensagensMs: 10_000 });
    const u = usuarioComToken(amb);
    const c = await autenticado(amb, u.token);
    for (let i = 0; i < 3; i += 1) c.ws.send(JSON.stringify({ tipo: "ping" }));
    expect(await c.fechou).toBe(FECHA.LIMITE);
  });
});
