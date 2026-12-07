import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type PluginOption } from "vite";
import { exigirAmbienteDoBuild } from "./src/ambiente.ts";
import { pluginCsp } from "./csp.ts";

// As variáveis vêm do .env da raiz do repositório (só VITE_PORTAL_*).
const raizRepo = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Cabeçalhos do servidor local e do preview. `frame-ancestors` não vale dentro de <meta>, então
 * fica aqui; em produção, o mesmo cabeçalho sai do edge (ver public/_headers).
 */
const cabecalhos = {
  "Content-Security-Policy": "frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex",
};

export default defineConfig(({ command, mode }) => {
  const plugins: PluginOption[] = [react(), tailwindcss()];

  if (command === "build") {
    // Sem as chaves do portal, o build para aqui (o mesmo critério do CRM).
    const ambiente = exigirAmbienteDoBuild(loadEnv(mode, raizRepo, "VITE_"));
    plugins.push(pluginCsp(ambiente.chavePublicaClerk, ambiente.urlApi));
  }

  return {
    envDir: raizRepo,
    envPrefix: ["VITE_PORTAL_CLERK_PUBLISHABLE_KEY", "VITE_PORTAL_API_URL"],
    plugins,
    server: { host: "127.0.0.1", port: 5281, strictPort: true, headers: cabecalhos },
    preview: { host: "127.0.0.1", port: 5281, strictPort: true, headers: cabecalhos },
    build: { sourcemap: false },
  };
});
