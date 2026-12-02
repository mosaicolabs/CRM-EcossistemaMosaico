import { defineConfig } from "vitest/config";

/** Config base do Vitest para os pacotes e apps do monorepo. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    passWithNoTests: true,
  },
});
