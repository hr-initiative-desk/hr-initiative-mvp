import type { Metadata } from "next";
import { copy } from "@/ui/copy";
import WorkPage from "@/components/pages/WorkPage";

export const metadata: Metadata = { title: copy.meta.titles.work };

export default function Page() {
  return <WorkPage />;
}
