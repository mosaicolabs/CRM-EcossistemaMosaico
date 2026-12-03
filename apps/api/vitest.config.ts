import { mergeConfig } from "vitest/config";
import base from "@mosaico-crm/config/vitest";

export default mergeConfig(base, {
  test: {
    globalSetup: ["./test/integracao/setup-banco.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
