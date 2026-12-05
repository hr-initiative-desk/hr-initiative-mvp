import type { MetadataRoute } from "next";

const BASE = "https://hr-initiative-mvp.vercel.app";
// Public pages only. The desk pages are open to guests too, so they are listed; /room needs a sign-in to be useful and is left out.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/welcome", "/intake", "/work", "/people", "/settings", "/privacy", "/terms", "/feedback"].map((p) => ({ url: `${BASE}${p}`, changeFrequency: "weekly" as const }));
}
