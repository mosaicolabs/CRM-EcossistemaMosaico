import { mergeConfig } from "vitest/config";
import base from "@mosaico-crm/config/vitest";

export default mergeConfig(base, {
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    setupFiles: ["./test/configuracao.ts"],
    // Sob carga do monorepo, 5 s (padrão) empatava com o `asyncUtilTimeout` dos `findBy*` (plano 005, revisão final M7).
    testTimeout: 15000,
  },
});
