import type { Metadata, Viewport } from "next";
import { Cinzel, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { copy } from "@/ui/copy";
import { ClerkProvider } from "@clerk/nextjs";
import ConvexClerk from "@/components/ConvexClerk";
import { backendMode } from "@/lib/config";
import DeskProvider from "@/components/desk/Providers";
import { SyncProvider } from "@/components/desk/MeetingSync";
import AppShell from "@/components/shell/AppShell";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: copy.appName,
  description: copy.tagline,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Our own fixed script: restores a saved light or dark choice, Simple or Full view, and the text size, before first paint.
const modeScript = `try{var m=localStorage.getItem("hrid-mode");if(m==="dark"||m==="light"){document.documentElement.setAttribute("data-mode",m)}var v=localStorage.getItem("hrid-view");if(v==="full"||v==="simple"){document.documentElement.setAttribute("data-view",v)}var t=localStorage.getItem("hrid-text");if(t==="112"||t==="125"||t==="150"){document.documentElement.setAttribute("data-text",t)}var o=localStorage.getItem("hrid-tone");if(o==="warm"||o==="contrast"){document.documentElement.setAttribute("data-tone",o)}}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${cinzel.variable} ${sourceSans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: modeScript }} />
      </head>
      <body className="min-h-full">
        {backendMode ? (
          <ClerkProvider>
            <ConvexClerk><DeskProvider><SyncProvider><AppShell>{children}</AppShell></SyncProvider></DeskProvider></ConvexClerk>
          </ClerkProvider>
        ) : (
          <DeskProvider><SyncProvider><AppShell>{children}</AppShell></SyncProvider></DeskProvider>
        )}
      </body>
    </html>
  );
}
