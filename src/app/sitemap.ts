import type { MetadataRoute } from "next";
import { SITE } from "@/lib/siteMeta";

const BASE = SITE;
// Public pages only. The desk pages are open to guests too, so they are listed; /room needs a sign-in to be useful and is left out.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/welcome", "/features", "/judges", "/intake", "/work", "/people", "/settings", "/guides", "/map", "/roadmap", "/privacy", "/terms"].map((p) => ({ url: `${BASE}${p}`, changeFrequency: "weekly" as const }));
}
