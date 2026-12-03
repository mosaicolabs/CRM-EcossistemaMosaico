import type { ContadorDeLimite } from "../casos-de-uso/portas.js";

/** Contador de limite em memória (janela fixa), com as chaves vistas para os testes. */
export class ContadorDeLimiteEmMemoria implements ContadorDeLimite {
  readonly baldes = new Map<string, { total: number; reiniciaEm: Date }>();

  async incrementar(chave: string, janelaMs: number, agora: Date): Promise<{ total: number; reiniciaEm: Date }> {
    const atual = this.baldes.get(chave);
    const balde =
      !atual || atual.reiniciaEm.getTime() <= agora.getTime()
        ? { total: 1, reiniciaEm: new Date(agora.getTime() + janelaMs) }
        : { total: atual.total + 1, reiniciaEm: atual.reiniciaEm };
    this.baldes.set(chave, balde);
    return { ...balde };
  }
}
