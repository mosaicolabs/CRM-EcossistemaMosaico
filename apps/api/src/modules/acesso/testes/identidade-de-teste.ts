import { falha, ok, type Resultado } from "@mosaico-crm/kernel";
import type { Identidade } from "../casos-de-uso/portas.js";

export interface ChamadaIdentidade {
  metodo: "convidar" | "revogarSessoes";
  argumento: string;
}

/** Identidade falsa que registra as chamadas, para provar quando (e se) elas acontecem. */
export class IdentidadeDeTeste implements Identidade {
  readonly chamadas: ChamadaIdentidade[] = [];
  private readonly tokens = new Map<string, { idExterno: string; emailVerificado: string | null; expiraEm: Date }>();

  /** Cadastra um token válido para `verificarToken`. */
  aceitarToken(token: string, identidade: { idExterno: string; emailVerificado: string | null; expiraEm?: Date }): void {
    this.tokens.set(token, { ...identidade, expiraEm: identidade.expiraEm ?? new Date("2999-01-01T00:00:00.000Z") });
  }

  async verificarToken(
    token: string,
  ): Promise<Resultado<{ idExterno: string; emailVerificado: string | null; expiraEm: Date }>> {
    const identidade = this.tokens.get(token);
    return identidade ? ok(identidade) : falha("SEM_SESSAO", "Sessão inválida.");
  }

  async convidar(email: string): Promise<void> {
    this.chamadas.push({ metodo: "convidar", argumento: email });
  }

  async revogarSessoes(idExterno: string): Promise<void> {
    this.chamadas.push({ metodo: "revogarSessoes", argumento: idExterno });
  }
}
