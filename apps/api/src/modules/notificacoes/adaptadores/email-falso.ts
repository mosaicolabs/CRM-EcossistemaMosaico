import type { Id } from "@mosaico-crm/kernel";
import type { EnvioDeEmail, MensagemEmail, RegistroAvisosParceiro } from "../casos-de-uso/portas-parceiro.js";

/** O que o adaptador falso guarda: só ids e a chave do modelo. Nunca destinatário nem corpo. */
export interface EnvioRegistrado {
  eventoId: Id;
  contaPortalId: Id;
  modeloChave: string;
  modeloVersao: number;
}

/**
 * Adaptador padrão (D15): não envia nada. Registra só ids em memória e no log, para provar o fluxo
 * sem tocar no provedor. Nunca recebe recusa por modelo não revisado (isso é do adaptador Resend).
 */
export class EmailFalso implements EnvioDeEmail {
  readonly enviados: EnvioRegistrado[] = [];

  constructor(private readonly registro?: RegistroAvisosParceiro) {}

  async enviar(mensagem: MensagemEmail): Promise<void> {
    const envio: EnvioRegistrado = {
      eventoId: mensagem.ids.eventoId,
      contaPortalId: mensagem.ids.contaPortalId,
      modeloChave: mensagem.modelo.chave,
      modeloVersao: mensagem.modelo.versao,
    };
    this.enviados.push(envio);
    this.registro?.info({ ...envio }, "e-mail falso registrado (nada foi enviado)");
  }
}
