import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import { legal } from "@/ui/copy/legal";

export const metadata: Metadata = { title: `${legal.terms.title} | HR Initiative Desk`, description: "Plain terms for the hackathon demo." };
export default function Page() { return <LegalPage {...legal.terms} />; }
