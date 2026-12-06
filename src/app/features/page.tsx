import type { Metadata } from "next";
import FeaturesPage from "@/components/features/FeaturesPage";
import { features } from "@/ui/copy/features";

export const metadata: Metadata = { title: features.metaTitle, description: features.metaDescription };
export default function Page() { return <FeaturesPage />; }
