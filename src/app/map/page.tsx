import type { Metadata } from "next";
import SitemapPage from "@/components/pages/SitemapPage";
import { sitemap } from "@/ui/copy/sitemap";

// The human sitemap lives at /map: /sitemap.xml (src/app/sitemap.ts) is the one for search engines.
export const metadata: Metadata = { title: sitemap.title, description: sitemap.subtitle };
export default function Page() { return <SitemapPage />; }
