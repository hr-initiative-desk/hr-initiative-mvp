import type { Metadata } from "next";
import { Suspense } from "react";
import RoadmapPage, { RoadmapView } from "@/components/pages/RoadmapPage";
import { roadmap } from "@/ui/copy/roadmap";

export const metadata: Metadata = { title: roadmap.title, description: roadmap.subtitle };
// The picked step is read from ?step= in the browser, so the page shell can be static.
export default function Page() { return <Suspense fallback={<RoadmapView step={null} />}><RoadmapPage /></Suspense>; }
