import { describe, expect, it, vi } from "vitest";
import { novoId } from "@mosaico-crm/kernel";
import { EmailFalso } from "../../src/modules/notificacoes/adaptadores/email-falso.js";
import { EmailResend } from "../../src/modules/notificacoes/adaptadores/email-resend.js";
import type { MensagemEmail } from "../../src/modules/notificacoes/casos-de-uso/portas-parceiro.js";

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

describe("notificacoes.email_resend", () => {
  it("resend_recusa_modelo_nao_revisado", async () => {
    const fetch = vi.fn();
    const resend = new EmailResend({ chave: CHAVE, remetente: REMETENTE, fetch });

    await expect(resend.enviar(mensagem(null))).rejects.toMatchObject({ codigo: "MODELO_NAO_REVISADO" });
    expect(fetch).not.toHaveBeenCalled();

    // O adaptador falso não recusa: envia normalmente e grava só ids.
    const falso = new EmailFalso();
    await falso.enviar(mensagem(null));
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
