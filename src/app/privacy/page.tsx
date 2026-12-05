import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import { legal } from "@/ui/copy/legal";

export const metadata: Metadata = { title: `${legal.privacy.title} | HR Initiative Desk`, description: "Where your notes go, and what stays sealed." };
export default function Page() { return <LegalPage {...legal.privacy} />; }
