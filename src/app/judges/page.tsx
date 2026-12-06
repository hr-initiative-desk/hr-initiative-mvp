import type { Metadata } from "next";
import JudgesPage from "@/components/judges/JudgesPage";
import { judges } from "@/ui/copy/judges";

export const metadata: Metadata = { title: judges.metaTitle, description: judges.metaDescription };
export default function Page() { return <JudgesPage />; }
