import type { Metadata } from "next";
import FeedbackPage from "@/components/legal/FeedbackPage";
import { legal } from "@/ui/copy/legal";

export const metadata: Metadata = { title: `${legal.feedback.title} | HR Initiative Desk`, description: "Report a bug or share an idea." };
export default function Page() { return <FeedbackPage />; }
