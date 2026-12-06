import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Prompts are read from disk at run time; make sure each route's bundle carries its file.
  outputFileTracingIncludes: { "/api/agent": ["./prompts/agent.md"], "/api/polish": ["./prompts/polish.md"], "/api/extract": ["./prompts/extract.md"], "/api/mcp": ["./prompts/extract.md", "./prompts/mcp-workflows.md"], "/api/followups": ["./prompts/followups.md"], "/api/documents": ["./prompts/documents.md"] },
  partialPrefetching: true,
  // The consent page must never sit inside another site's frame (clickjacking of Allow, RFC 6749 section 10.13).
  async headers() {
    return [{ source: "/oauth/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }] }];
  },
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
