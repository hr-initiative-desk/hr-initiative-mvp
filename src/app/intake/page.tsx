import type { Metadata } from "next";
import { copy } from "@/ui/copy";
import IntakePage from "@/components/pages/IntakePage";

export const metadata: Metadata = { title: copy.meta.titles.intake };

export default function Page() {
  return <IntakePage />;
}
