export interface OpcoesLacoOutbox {
  executor: { processarPendentes(): Promise<{ processados: number; falharam: number }> };
  intervaloMs: number;
  /** Chamado com as contagens de cada rodada que fez algo, e com `null` se a rodada lançou. */
  aoRodar?: (resultado: { processados: number; falharam: number } | null) => void;
  /** Chamado a cada rodada que terminou sem lançar, mesmo sem eventos (batimento do healthcheck). */
  aoBater?: () => void;
}

/** Roda o executor do outbox a cada `intervaloMs`, sem sobreposição. `parar` espera a rodada atual. */
export function iniciarLacoOutbox(opcoes: OpcoesLacoOutbox): { parar(): Promise<void> } {
  let parado = false;
  let temporizador: NodeJS.Timeout | undefined;
  let emAndamento: Promise<void> = Promise.resolve();

  const rodar = async (): Promise<void> => {
    try {
      const r = await opcoes.executor.processarPendentes();
      if (r.processados > 0 || r.falharam > 0) opcoes.aoRodar?.(r);
      opcoes.aoBater?.();
    } catch {
      opcoes.aoRodar?.(null);
    }
  };
  const agendar = (): void => {
    if (parado) return;
    temporizador = setTimeout(() => {
      emAndamento = rodar().finally(agendar);
    }, opcoes.intervaloMs);
  };
  agendar();

  return {
    async parar() {
      parado = true;
      if (temporizador) clearTimeout(temporizador);
      await emAndamento;
    },
  };
}
