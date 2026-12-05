import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Prompts are read from disk at run time; make sure each route's bundle carries its file.
  outputFileTracingIncludes: { "/api/agent": ["./prompts/agent.md"], "/api/polish": ["./prompts/polish.md"], "/api/extract": ["./prompts/extract.md"], "/api/mcp": ["./prompts/extract.md"], "/api/followups": ["./prompts/followups.md"], "/api/documents": ["./prompts/documents.md"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
