"use client";

// The /features page: every part of the desk as a card that plays. Press a card and a dialog plays it through in a
// few steps, ending with a link to the real thing on the demo desk. /features#mcp opens a card directly (for links and
// recordings). Below the cards: the MCP tools and things to say in Claude, with copy buttons. Made up data only.
// It sits outside the app frame like /welcome (AppShell renders it bare) and borrows welcome.css for buttons and motion.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, Bot, CalendarClock, FileText, Gauge, Mail, MessagesSquare, MonitorUp, Play, Plug, Radio, SlidersHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { copy } from "@/ui/copy";
import { features as F, type FeatureId } from "@/ui/copy/features";
import { fromHash } from "@/lib/features/player";
import { McpShowcase } from "./McpShowcase";
import { Player } from "./Player";
import "@/components/welcome/welcome.css";
import "./features.css";

const ICONS: Record<FeatureId, LucideIcon> = {
  dial: SlidersHorizontal, mcp: Plug, sources: CalendarClock, agent: Bot, room: Radio, brief: MessagesSquare,
  roi: Gauge, followups: Mail, documents: FileText, desktop: MonitorUp, reminders: BellRing,
};

function Dot() { return <span className="text-laurel">.</span>; }

export default function FeaturesPage() {
  const [openId, setOpenId] = useState<FeatureId | null>(null);
  // A hash names a card to open (#mcp), on load and when it changes.
  useEffect(() => {
    const read = () => setOpenId(fromHash(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const show = (id: FeatureId | null) => {
    setOpenId(id);
    const url = `${window.location.pathname}${window.location.search}${id ? `#${id}` : ""}`;
    window.history.replaceState(null, "", url);
  };
  const feature = F.list.find((x) => x.id === openId) ?? null;

  return (
    <div className="wl ft mx-auto w-full max-w-[1240px] px-[max(4vw,16px)]">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <Link href="/welcome" className="font-display text-lg font-bold text-laurel no-underline">{copy.appName}</Link>
        <nav className="flex flex-wrap items-center gap-2">
          <Link href="/welcome" className="wl-btn" style={{ minHeight: 44, padding: "0 18px", border: 0 }}>{F.back}</Link>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className="wl-btn" style={{ minHeight: 44, padding: "0 18px" }}>{F.tryDemo}</a>
        </nav>
      </header>

      <main id="main">
        <section className="py-[clamp(20px,5vw,56px)]">
          <p className="text-xs font-bold tracking-[.1em] text-laurel-ink uppercase">{F.kicker}</p>
          <h1 className="mt-2 max-w-[20ch] font-display text-[clamp(32px,4.4vw,56px)] leading-[1.06] font-bold tracking-[-0.01em] text-ink">{F.title}<Dot /></h1>
          <p className="mt-4 max-w-[62ch] text-lg text-ink-body">{F.lede}</p>
        </section>

        <ul className="ft-grid" data-testid="feature-grid">
          {F.list.map((x, i) => {
            const Icon = ICONS[x.id];
            return (
              <li key={x.id} style={{ ["--i" as string]: i }}>
                <button type="button" className="ft-tile" data-testid={`feature-card-${x.id}`} aria-haspopup="dialog" aria-label={F.playLabel(x.title)} onClick={() => show(x.id)}>
                  <span className="ft-tile-top">
                    <span className="ft-ico"><Icon size={22} aria-hidden /></span>
                    <span className="ft-kick">{x.kicker}</span>
                  </span>
                  <span className="ft-tile-title">{x.title}</span>
                  <span className="ft-tile-line">{x.line}</span>
                  <span className="ft-playchip"><Play size={14} aria-hidden />{F.play}<small>{x.steps.length}</small></span>
                </button>
              </li>
            );
          })}
        </ul>

        <McpShowcase />

        <section className="wl-rv my-10 flex flex-wrap items-center justify-between gap-6 rounded-xl border border-line bg-laurel-soft p-6 sm:px-10">
          <div>
            <p className="font-display text-[clamp(22px,3vw,34px)] font-bold text-ink">{F.closing}<Dot /></p>
            <p className="mt-2 text-ink-body">{F.closingHint}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className="wl-btn wl-btn-solid">{F.tryDemo}<ArrowRight size={18} aria-hidden /></a>
        </section>
      </main>
      <Player feature={feature} onClose={() => show(null)} />
    </div>
  );
}
