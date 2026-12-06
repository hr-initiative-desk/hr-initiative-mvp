import type { Metadata } from "next";
import SprigApp from "@/components/desk/SprigApp";
import { sprigPop as t } from "@/ui/copy/sprigPop";

// The Sprig desktop app's window (desktop/sprig-app): a see-through, frameless, always-on-top window. The page paints no
// background at all, so only Sprig and her bubble show on the person's screen. Server rendered, so it never flashes paper.
export const metadata: Metadata = { title: t.app.metaTitle, description: t.app.title, robots: { index: false } };

export default function Page() {
  return (
    <>
      <style>{"html,body{background:transparent!important}"}</style>
      <SprigApp desktop />
    </>
  );
}
