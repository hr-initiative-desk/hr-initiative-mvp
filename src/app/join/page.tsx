import type { Metadata } from "next";
import JoinPage from "@/components/JoinPage";

export const metadata: Metadata = { title: "Join the desk", robots: { index: false } };
export default function Page() { return <JoinPage />; }
