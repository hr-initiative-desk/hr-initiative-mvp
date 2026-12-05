// Config for `npm run eval`: runs the fixtures through a reader and writes a dated report to evals/results/.
// "server-only" throws outside Next, so it is stubbed here to let the eval call the same paid providers the API route uses.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./server-only-stub.ts", import.meta.url)),
    },
  },
  test: { environment: "node", include: ["evals/run.eval.ts"], testTimeout: 600_000 },
});
