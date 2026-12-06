import { avisar } from "@mosaico-crm/ui";

/** Copia o código da ocorrência para a área de transferência e avisa; sem permissão, só avisa para ler o código. */
export async function copiarCodigoSuporte(codigo: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(codigo);
    avisar.sucesso("Código copiado.", { id: "copiar-codigo-suporte" });
  } catch {
    avisar.aviso(`Não deu para copiar. O código é ${codigo}.`, { id: "copiar-codigo-suporte" });
  }
}
