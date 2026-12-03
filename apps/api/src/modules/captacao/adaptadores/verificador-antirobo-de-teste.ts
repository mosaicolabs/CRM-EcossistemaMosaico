import { TOKEN_ANTIROBO_DE_TESTE } from "@mosaico-crm/contracts";
import type { VerificadorAntiRobo } from "../casos-de-uso/portas.js";

export type AmbienteDaApi = "development" | "test" | "production";

/**
 * Adaptador anti-robô DE TESTE (D8): aprova só o token fixo `TOKEN_ANTIROBO_DE_TESTE`
 * ("teste-local-ok"). Recusa ser criado em `production`: a API de produção não sobe com ele.
 * Antes de qualquer captação real entra o adaptador do Turnstile.
 */
export class VerificadorAntiRoboDeTeste implements VerificadorAntiRobo {
  constructor(ambiente: AmbienteDaApi) {
    if (ambiente !== "development" && ambiente !== "test") {
      throw new Error("Adaptador anti-robô de teste recusado fora de development/test.");
    }
  }

  async verificar(token: string): Promise<boolean> {
    return token === TOKEN_ANTIROBO_DE_TESTE;
  }
}

/**
 * Escolhe o verificador do ambiente. Hoje só existe o de teste; em `production` lança (a API não
 * inicia) até o adaptador do Turnstile existir.
 */
export function criarVerificadorAntiRobo(ambiente: AmbienteDaApi): VerificadorAntiRobo {
  return new VerificadorAntiRoboDeTeste(ambiente);
}
