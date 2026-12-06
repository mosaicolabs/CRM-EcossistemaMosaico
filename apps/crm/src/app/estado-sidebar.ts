/** Só `"true"` ou `"false"` fica guardado: nenhum dado pessoal vai ao armazenamento do navegador. */
const CHAVE = "crm.sidebar.recolhida";

export function lerSidebarRecolhida(): boolean {
  try {
    return window.localStorage.getItem(CHAVE) === "true";
  } catch {
    return false;
  }
}

export function gravarSidebarRecolhida(recolhida: boolean): void {
  try {
    window.localStorage.setItem(CHAVE, recolhida ? "true" : "false");
  } catch {
    // Armazenamento bloqueado: o estado só não é lembrado.
  }
}
