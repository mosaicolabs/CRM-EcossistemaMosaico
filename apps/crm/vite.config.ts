import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type PluginOption } from "vite";
import { lerAmbiente } from "./src/ambiente.ts";
import { pluginCsp } from "./csp.ts";

// As variáveis vêm do .env da raiz do repositório (só VITE_*).
const raizRepo = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ command, mode }) => {
  const plugins: PluginOption[] = [react(), tailwindcss()];

  if (command === "build") {
    const ambiente = lerAmbiente(loadEnv(mode, raizRepo, "VITE_"));
    if (!ambiente.ok) {
      throw new Error(
        `Build recusado: defina ${ambiente.ausentes.join(", ")} no .env da raiz (ou no ambiente). Sem isso o app sairia quebrado.`,
      );
    }
    plugins.push(pluginCsp(ambiente.chavePublicaClerk, ambiente.urlApi));
  }

  return {
    envDir: raizRepo,
    envPrefix: ["VITE_CLERK_PUBLISHABLE_KEY", "VITE_API_URL"],
    plugins,
    server: { host: "127.0.0.1", port: 5280, strictPort: true },
    preview: { host: "127.0.0.1", port: 5280, strictPort: true },
    // React + Clerk + Phosphor passam um pouco de 500 kB minificado; app interno de uma só tela por ora.
    build: { sourcemap: false, chunkSizeWarningLimit: 800 },
  };
});
