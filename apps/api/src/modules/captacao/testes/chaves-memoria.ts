import type { ChaveDaCaptacao, ChavesDeFormulario } from "../casos-de-uso/portas.js";

/** Chaves de formulário em memória: só as ATIVAS resolvem (as outras viram `null`, como no adaptador real). */
export class ChavesDeFormularioEmMemoria implements ChavesDeFormulario {
  private readonly chaves = new Map<string, { chave: ChaveDaCaptacao; ativa: boolean }>();

  adicionar(valor: string, chave: ChaveDaCaptacao, ativa = true): void {
    this.chaves.set(valor, { chave, ativa });
  }

  async resolver(valor: string): Promise<ChaveDaCaptacao | null> {
    const c = this.chaves.get(valor);
    return c && c.ativa ? c.chave : null;
  }
}
