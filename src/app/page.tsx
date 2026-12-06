import type { Metadata } from "next";
import TodayPage from "@/components/pages/TodayPage";
import { copy } from "@/ui/copy";
import { shareCard } from "@/lib/siteMeta";

// Only the home page names itself as the canonical address; other pages share the card but not the URL.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: copy.appName, locale: "en_US", url: "/", title: copy.meta.homeTitle, description: copy.meta.cardDescription, images: [shareCard] },
};

export default function Home() {
  return <TodayPage />;
}
