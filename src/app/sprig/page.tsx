import type { Metadata } from "next";
import SprigApp from "@/components/desk/SprigApp";
import { sprigPop as t } from "@/ui/copy/sprigPop";

// Sprig as her own app. Its own manifest (public/sprig.webmanifest, scope /sprig) makes Chrome and Edge offer
// "Install Sprig" as an app separate from the desk. The desktop app's window is /sprig/desktop.
export const metadata: Metadata = {
  title: t.app.metaTitle,
  description: t.app.title,
  manifest: "/sprig.webmanifest",
  appleWebApp: { capable: true, title: t.app.metaTitle, statusBarStyle: "default" },
};

export default function Page() { return <SprigApp desktop={false} />; }
