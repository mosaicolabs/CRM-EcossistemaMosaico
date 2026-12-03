import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const aqui = path.dirname(fileURLToPath(import.meta.url));
export const raizDoRepositorio = path.resolve(aqui, "../../../..");

/** URL do banco de testes (`crm_teste`). Falha com mensagem clara se faltar. Nunca imprime o valor. */
export function urlDoBancoDeTeste(): string {
  config({ path: path.join(raizDoRepositorio, ".env"), quiet: true });
  const url = process.env["DATABASE_URL_TESTE"];
  if (!url) {
    throw new Error(
      "DATABASE_URL_TESTE não definida. Copie .env.example para .env e rode `pnpm db:up`.",
    );
  }
  let nomeDoBanco = "";
  try {
    nomeDoBanco = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  } catch {
    // URL inválida: cai na recusa abaixo, sem imprimir o valor.
  }
  if (!nomeDoBanco.endsWith("_teste")) {
    throw new Error(
      "DATABASE_URL_TESTE recusada: o nome do banco precisa terminar em _teste (os testes truncam tabelas).",
    );
  }
  return url;
}
