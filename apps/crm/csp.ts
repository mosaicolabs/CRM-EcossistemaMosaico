import type { Plugin } from "vite";

/** Host do Frontend API do Clerk, derivado da chave pública (base64 após pk_test_/pk_live_, sem o `$` final). */
export function hostClerk(chavePublica: string): string {
  const m = /^pk_(?:test|live)_(.+)$/.exec(chavePublica);
  if (!m?.[1]) throw new Error("VITE_CLERK_PUBLISHABLE_KEY inválida: esperado pk_test_… ou pk_live_….");
  const host = Buffer.from(m[1], "base64").toString("utf8").replace(/\$+$/, "");
  if (!/^[a-z0-9.-]+$/i.test(host)) throw new Error("VITE_CLERK_PUBLISHABLE_KEY inválida: host do Clerk ilegível.");
  return host;
}

export function montarCsp(chavePublica: string, urlApi: string): string {
  const clerk = `https://${hostClerk(chavePublica)}`;
  const api = new URL(urlApi).origin;
  // Canal de avisos (WebSocket) na mesma origem da API: ws:// em http, wss:// em https.
  const tempoReal = api.replace(/^http/, "ws");
  const turnstile = "https://challenges.cloudflare.com";
  return [
    "default-src 'self'",
    `script-src 'self' ${clerk} ${turnstile}`,
    // O Clerk injeta estilos em linha; sem 'unsafe-inline' os componentes dele quebram.
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${api} ${tempoReal} ${clerk}`,
    "img-src 'self' data: https://img.clerk.com",
    "font-src 'self' data:",
    `frame-src ${clerk} ${turnstile}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/** Só no build: o dev do Vite injeta scripts em linha (React Refresh) e quebraria com CSP estrita. */
export function pluginCsp(chavePublica: string, urlApi: string): Plugin {
  return {
    name: "mosaico-csp",
    apply: "build",
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: montarCsp(chavePublica, urlApi) },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}
