/**
 * Único ponto que lê variáveis do build. O front só pode conhecer VITE_CLERK_PUBLISHABLE_KEY
 * (chave pública) e VITE_API_URL. Nenhum segredo entra em variável VITE_*.
 */
export type Ambiente =
  | { ok: true; chavePublicaClerk: string; urlApi: string }
  | { ok: false; ausentes: string[] };

export function lerAmbiente(env: Record<string, unknown>): Ambiente {
  const chave = typeof env.VITE_CLERK_PUBLISHABLE_KEY === "string" ? env.VITE_CLERK_PUBLISHABLE_KEY.trim() : "";
  const url = typeof env.VITE_API_URL === "string" ? env.VITE_API_URL.trim() : "";
  const ausentes: string[] = [];
  if (chave === "") ausentes.push("VITE_CLERK_PUBLISHABLE_KEY");
  if (url === "") ausentes.push("VITE_API_URL");
  if (ausentes.length > 0) return { ok: false, ausentes };
  return { ok: true, chavePublicaClerk: chave, urlApi: url };
}
