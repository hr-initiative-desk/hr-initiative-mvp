import type { Metadata } from "next";
import { guides } from "@/ui/copy/guides";
import GuidesPage from "@/components/guides/GuidesPage";

export const metadata: Metadata = { title: guides.title, description: guides.lede };

export default function Page() {
  return <GuidesPage />;
}
