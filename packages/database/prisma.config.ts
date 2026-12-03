import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// O .env fica na raiz do monorepo. Nunca imprimimos seu conteúdo.
config({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `generate` não conecta; o valor de reserva só evita falha em clone sem .env.
  // `migrate` sem DATABASE_URL real falha ao conectar (host inexistente).
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://sem-url-configurada.invalid:5432/x" },
});
