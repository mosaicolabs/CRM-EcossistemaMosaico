import { mergeConfig } from "vitest/config";
import base from "@mosaico-crm/config/vitest";

export default mergeConfig(base, {
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    setupFiles: ["./test/configuracao.ts"],
  },
});
