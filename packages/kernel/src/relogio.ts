/** Fonte de tempo injetável, para o domínio ser determinístico em teste. */
export interface Relogio {
  agora(): Date;
}

export class RelogioDoSistema implements Relogio {
  agora(): Date {
    return new Date();
  }
}

/** Relógio de teste: parado até alguém chamar `avancar`. */
export class RelogioFixo implements Relogio {
  private instante: number;

  constructor(inicio: Date) {
    this.instante = inicio.getTime();
  }

  agora(): Date {
    return new Date(this.instante);
  }

  avancar(ms: number): void {
    this.instante += ms;
  }
}
