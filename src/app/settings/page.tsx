import type { Metadata } from "next";
import { copy } from "@/ui/copy";
import SettingsPage from "@/components/pages/SettingsPage";

export const metadata: Metadata = { title: copy.meta.titles.settings };

export default function Page() {
  return <SettingsPage />;
}
