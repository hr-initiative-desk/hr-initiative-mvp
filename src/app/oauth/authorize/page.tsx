import type { Metadata } from "next";
import ConsentPage from "@/components/oauth/ConsentPage";
import { oauth } from "@/ui/copy/oauth";

export const metadata: Metadata = { title: oauth.metaTitle, robots: { index: false } };
export default function Page() { return <ConsentPage />; }
