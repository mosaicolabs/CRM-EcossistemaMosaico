import { describe, expect, it, vi } from "vitest";
import { novoId } from "@mosaico-crm/kernel";
import { EmailFalso } from "../../src/modules/notificacoes/adaptadores/email-falso.js";
import { EmailResend } from "../../src/modules/notificacoes/adaptadores/email-resend.js";
import { AvisosAoParceiro } from "../../src/modules/notificacoes/casos-de-uso/avisos-ao-parceiro.js";
import { SemearModelos } from "../../src/modules/notificacoes/casos-de-uso/semear-modelos.js";
import type { EnvioDeEmail, MensagemEmail } from "../../src/modules/notificacoes/casos-de-uso/portas-parceiro.js";
import {
  ContasPortalAtivasEmMemoria,
  RegistroEmMemoria,
  RepositorioAvisosPortalEmMemoria,
  RepositorioEnviosEmMemoria,
  RepositorioModelosEmMemoria,
} from "../../src/modules/notificacoes/testes/avisos-portal-memoria.js";
import { RelogioFixo } from "@mosaico-crm/kernel";

// Adaptador Resend (plano 006, Tarefa D) com `fetch` falso: nenhuma chamada real à Resend.

/** Captura o erro de uma promessa que deve falhar, com o formato esperado. */
async function erroDe(promessa: Promise<void>): Promise<Error & { codigo?: string }> {
  try {
    await promessa;
  } catch (erro) {
    return erro as Error & { codigo?: string };
  }
  throw new Error("esperava que o envio falhasse");
}

const CHAVE = "re_teste_chave_falsa";
const REMETENTE = "Mosaico <nao-responda@exemplo.test>";
const DESTINO = "destino.sigiloso@exemplo.test";

function mensagem(revisadoPelaMarcaEm: Date | null): MensagemEmail {
  return {
    para: DESTINO,
    assunto: "Assunto de teste",
    texto: "Texto de teste",
    html: "<p>Texto de teste</p>",
    idempotencia: `${novoId()}:${novoId()}`,
    modelo: { chave: "LEAD_ENTREGUE", versao: 1, revisadoPelaMarcaEm },
    ids: { eventoId: novoId(), contaPortalId: novoId() },
  };
}

/** Caso de uso de avisos ao parceiro com portas em memória e o e-mail informado (o Resend, aqui). */
function montarCasoDeUso(email: EnvioDeEmail) {
  const relogio = new RelogioFixo(new Date("2026-12-07T12:00:00.000Z"));
  const modelos = new RepositorioModelosEmMemoria();
  const envios = new RepositorioEnviosEmMemoria();
  const contas = new ContasPortalAtivasEmMemoria();
  const registro = new RegistroEmMemoria();
  const avisos = new AvisosAoParceiro({
    avisosPortal: new RepositorioAvisosPortalEmMemoria(),
    modelos,
    envios,
    email,
    contas,
    relogio,
    urlPortal: "https://portal.exemplo.test",
    registro,
  });
  return { avisos, envios, contas, registro, modelos, relogio };
}

describe("notificacoes.email_resend", () => {
  it("resend_recusa_modelo_nao_revisado", async () => {
    const fetch = vi.fn();
    const resend = new EmailResend({ chave: CHAVE, remetente: REMETENTE, fetch });

    await expect(resend.enviar(mensagem(null))).rejects.toMatchObject({ codigo: "MODELO_NAO_REVISADO" });
    expect(fetch).not.toHaveBeenCalled();

    // No caso de uso, a recusa registra e segue: o envio vira RECUSADO, nada é lançado e não há reenvio.
    const m = montarCasoDeUso(resend);
    await new SemearModelos({ modelos: m.modelos, relogio: m.relogio }).executar();
    const contaId = novoId();
    const contaPortalId = novoId();
    m.contas.cadastrar(contaId, { contaPortalId, email: DESTINO, nivel: "2_LISTA" });
    const eventoId = novoId();
    const evento = { eventoId, contaId, chave: "LEAD_ENTREGUE" as const, leadId: novoId() };

    await expect(m.avisos.enviar(evento, ["EMAIL"])).resolves.toBeUndefined();
    await m.avisos.enviar(evento, ["EMAIL"]);
    expect(fetch).not.toHaveBeenCalled();
    expect(await m.envios.estado(eventoId, contaPortalId)).toBe("RECUSADO");

    // O registro leva só ids e o código; nunca o destinatário, o assunto ou o corpo.
    const avisos = m.registro.registros.filter((r) => r.nivel === "warn");
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.dados).toEqual({ eventoId, contaPortalId, codigo: "MODELO_NAO_REVISADO" });
    expect(JSON.stringify(m.registro.registros)).not.toContain(DESTINO);

    // O adaptador falso não recusa: envia normalmente e grava só ids.
    const falso = new EmailFalso();
    await falso.enviar(mensagem(null));
    expect(falso.enviados).toHaveLength(1);
  });

  it("resend_recusa_texto_pendente", async () => {
    const casos: Array<[string, Partial<MensagemEmail>]> = [
      ["assunto", { assunto: "[PENDENTE: assunto]" }],
      ["texto", { texto: "Olá. [PENDENTE: frase]" }],
      ["html", { html: "<p>[PENDENTE: frase]</p>" }],
    ];
    for (const [campo, trecho] of casos) {
      const fetch = vi.fn();
      const resend = new EmailResend({ chave: CHAVE, remetente: REMETENTE, fetch });
      // Modelo revisado: só a pendência no conteúdo deve barrar o envio.
      const m = mensagem(new Date("2026-12-01T10:00:00.000Z"));
      await expect(resend.enviar({ ...m, ...trecho }), campo).rejects.toMatchObject({ codigo: "MODELO_NAO_REVISADO" });
      expect(fetch, campo).not.toHaveBeenCalled();
    }

    // O adaptador falso segue enviando, mesmo com pendência.
    const falso = new EmailFalso();
    await falso.enviar({ ...mensagem(null), assunto: "[PENDENTE: assunto]" });
    expect(falso.enviados).toHaveLength(1);
  });

  it("resend_monta_requisicao_certa", async () => {
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    const resend = new EmailResend({ chave: CHAVE, remetente: REMETENTE, fetch });
    const m = mensagem(new Date("2026-12-01T10:00:00.000Z"));

    await resend.enviar(m);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    const cabecalhos = init.headers as Record<string, string>;
    expect(cabecalhos["Authorization"]).toBe(`Bearer ${CHAVE}`);
    expect(cabecalhos["Idempotency-Key"]).toBe(m.idempotencia);
    expect(JSON.parse(String(init.body))).toEqual({
      from: REMETENTE,
      to: [DESTINO],
      subject: m.assunto,
      text: m.texto,
      html: m.html,
    });
  });

  it("resend_erro_http_e_timeout_lancam_sem_destinatario_nem_corpo", async () => {
    const m = mensagem(new Date("2026-12-01T10:00:00.000Z"));

    const recusado = new EmailResend({
      chave: CHAVE,
      remetente: REMETENTE,
      fetch: vi.fn(async () => new Response("erro", { status: 500 })),
    });
    const erroHttp = await erroDe(recusado.enviar(m));
    expect(erroHttp).toBeInstanceOf(Error);
    expect(erroHttp.codigo).toBe("ENVIO_RECUSADO");
    expect(erroHttp.message).not.toContain(DESTINO);
    expect(erroHttp.message).not.toContain(m.html);

    // Timeout: o fetch só termina quando o sinal de cancelamento dispara.
    const pendente = new EmailResend({
      chave: CHAVE,
      remetente: REMETENTE,
      timeoutMs: 20,
      fetch: vi.fn(
        (_url: string | URL | Request, init?: RequestInit) =>
          new Promise<Response>((_, rejeitar) => {
            init?.signal?.addEventListener("abort", () => rejeitar(new DOMException("aborted", "AbortError")));
          }),
      ),
    });
    const erroTempo = await erroDe(pendente.enviar(m));
    expect(erroTempo.codigo).toBe("TEMPO_ESGOTADO");
    expect(erroTempo.message).not.toContain(DESTINO);
  });
});
