import { ErroDeEmail, type EnvioDeEmail, type MensagemEmail } from "../casos-de-uso/portas-parceiro.js";

const URL_RESEND = "https://api.resend.com/emails";
const TIMEOUT_PADRAO_MS = 10_000;
const MARCADOR_PENDENTE = "[PENDENTE";

/** Qualquer assunto, texto ou html com pendência de conteúdo não sai para o provedor. */
function temPendencia(mensagem: MensagemEmail): boolean {
  return [mensagem.assunto, mensagem.texto, mensagem.html].some((trecho) => trecho.includes(MARCADOR_PENDENTE));
}

export interface OpcoesEmailResend {
  chave: string;
  remetente: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Adaptador Resend (D15). Escrito e testado, mas desligado por padrão (`CRM_EMAIL_PROVEDOR=falso`).
 * Sem dependência nova: usa o `fetch` do Node contra a API fixa da Resend, com timeout e
 * `Idempotency-Key`. Recusa modelo sem revisão da marca, e qualquer texto com `[PENDENTE`, antes
 * de qualquer chamada (o mesmo código `MODELO_NAO_REVISADO`).
 */
export class EmailResend implements EnvioDeEmail {
  private readonly fetchDeRede: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly opcoes: OpcoesEmailResend) {
    this.fetchDeRede = opcoes.fetch ?? globalThis.fetch;
    this.timeoutMs = opcoes.timeoutMs ?? TIMEOUT_PADRAO_MS;
  }

  async enviar(mensagem: MensagemEmail): Promise<void> {
    if (mensagem.modelo.revisadoPelaMarcaEm === null || temPendencia(mensagem)) {
      throw new ErroDeEmail("MODELO_NAO_REVISADO");
    }

    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), this.timeoutMs);
    try {
      const resposta = await this.fetchDeRede(URL_RESEND, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.opcoes.chave}`,
          "Content-Type": "application/json",
          "Idempotency-Key": mensagem.idempotencia,
        },
        body: JSON.stringify({
          from: this.opcoes.remetente,
          to: [mensagem.para],
          subject: mensagem.assunto,
          text: mensagem.texto,
          html: mensagem.html,
        }),
        signal: controlador.signal,
      });
      // Descarta o corpo da resposta sem ler nem registrar nada dele.
      await resposta.text().catch(() => undefined);
      if (!resposta.ok) throw new ErroDeEmail("ENVIO_RECUSADO", resposta.status);
    } catch (erro) {
      if (erro instanceof ErroDeEmail) throw erro;
      throw controlador.signal.aborted ? new ErroDeEmail("TEMPO_ESGOTADO") : new ErroDeEmail("FALHA_DE_REDE");
    } finally {
      clearTimeout(temporizador);
    }
  }
}
