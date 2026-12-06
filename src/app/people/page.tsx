import type { Metadata } from "next";
import { copy } from "@/ui/copy";
import PeoplePage from "@/components/pages/PeoplePage";

export const metadata: Metadata = { title: copy.meta.titles.people };

export default function Page() {
  return <PeoplePage />;
}
