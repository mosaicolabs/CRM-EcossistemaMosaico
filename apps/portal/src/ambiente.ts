/**
 * Único ponto que lê variáveis do build do portal. O front só conhece VITE_PORTAL_CLERK_PUBLISHABLE_KEY
 * (chave pública do app Clerk do portal) e VITE_PORTAL_API_URL. Nenhum segredo entra em variável VITE_*.
 */
export type Ambiente = { ok: true; chavePublicaClerk: string; urlApi: string } | { ok: false; ausentes: string[] };

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

export function lerAmbiente(env: Record<string, unknown>): Ambiente {
  const chave = texto(env.VITE_PORTAL_CLERK_PUBLISHABLE_KEY);
  const url = texto(env.VITE_PORTAL_API_URL);
  const ausentes: string[] = [];
  if (chave === "") ausentes.push("VITE_PORTAL_CLERK_PUBLISHABLE_KEY");
  if (url === "") ausentes.push("VITE_PORTAL_API_URL");
  if (ausentes.length > 0) return { ok: false, ausentes };
  return { ok: true, chavePublicaClerk: chave, urlApi: url };
}

/** Para o build (vite.config): sem as variáveis, ou com uma URL inválida, o build para com mensagem clara. */
export function exigirAmbienteDoBuild(env: Record<string, unknown>): { chavePublicaClerk: string; urlApi: string } {
  const ambiente = lerAmbiente(env);
  if (!ambiente.ok) {
    throw new Error(
      `Build recusado: defina ${ambiente.ausentes.join(", ")} no .env da raiz (ou no ambiente). Sem isso o portal sairia quebrado.`,
    );
  }
  try {
    new URL(ambiente.urlApi);
  } catch {
    throw new Error("Build recusado: VITE_PORTAL_API_URL não é uma URL válida.");
  }
  return { chavePublicaClerk: ambiente.chavePublicaClerk, urlApi: ambiente.urlApi };
}
