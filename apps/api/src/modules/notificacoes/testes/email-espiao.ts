import type { EnvioDeEmail, MensagemEmail } from "../casos-de-uso/portas-parceiro.js";

/**
 * Espião do envio de e-mail (só testes): guarda a mensagem INTEIRA, com destinatário e corpo, para
 * o teste conferir o que sairia. `falharProxima` faz a próxima chamada lançar.
 */
export class EmailEspiao implements EnvioDeEmail {
  readonly enviados: MensagemEmail[] = [];
  private readonly falhas: Error[] = [];

  falharProxima(erro: Error): void {
    this.falhas.push(erro);
  }

  async enviar(mensagem: MensagemEmail): Promise<void> {
    const falha = this.falhas.shift();
    if (falha) throw falha;
    this.enviados.push({ ...mensagem });
  }
}
