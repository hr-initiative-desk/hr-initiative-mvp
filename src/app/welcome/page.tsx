import type { Metadata } from "next";
import WelcomePage from "@/components/welcome/WelcomePage";
import { welcome } from "@/ui/copy/welcome";

export const metadata: Metadata = { title: welcome.metaTitle, description: welcome.metaDescription };
export default function Page() { return <WelcomePage />; }
