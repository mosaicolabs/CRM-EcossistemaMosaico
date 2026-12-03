import { mergeConfig } from "vitest/config";
import base from "@mosaico-crm/config/vitest";

export default mergeConfig(base, {
  test: {
    globalSetup: ["./test/integracao/setup-banco.ts"],
    // Os testes de integração compartilham o crm_teste e truncam tabelas: um arquivo por vez.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
