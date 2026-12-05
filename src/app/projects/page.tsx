import { Suspense } from "react";
import ProjectPage from "@/components/pages/ProjectPage";

// The project is read from ?p= in the browser, so the page shell can be static.
export default function Page() {
  return <Suspense fallback={null}><ProjectPage /></Suspense>;
}
