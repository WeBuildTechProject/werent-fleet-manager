// Prove unitarie (vitest). Configurazione separata da vite.config.ts: quella carica i plugin di TanStack Start e di
// Cloudflare, che alle prove delle funzioni pure non servono.
import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs"],
    environment: "node",
  },
});
