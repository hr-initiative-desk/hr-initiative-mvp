import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "app", environment: "node", include: ["src/**/*.test.ts"] } },
      // Convex functions run in convex-test's mock backend under the edge runtime.
      { resolve: { alias }, test: { name: "convex", environment: "edge-runtime", include: ["convex/**/*.test.ts"], server: { deps: { inline: ["convex-test"] } } } },
    ],
  },
});
