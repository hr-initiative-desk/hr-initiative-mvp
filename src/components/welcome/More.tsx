"use client";

// Beyond the board, on /welcome: the Monday brief landing in a Slack channel (the post slides in when the section comes
// into view, and "Post it again" replays it), a question asked from Claude over MCP, and three short lines for the live
// room, cost and time saved, and meeting sources. Made up data only; the numbers say Sample. Links to /features.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Gauge, Hash, Lock, Mail, Radio, RotateCcw, Sparkles, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { welcome as w } from "@/ui/copy/welcome";
import { useStill } from "./useStill";

const m = w.more;

function Mini({ icon: Icon, head, body, extra, href }: { icon: LucideIcon; head: string; body: string; extra?: React.ReactNode; href: string }) {
  return (
    <li>
      <Link href={href} className="wl-lift flex h-full gap-4 rounded-xl border border-line bg-raised p-5 text-ink no-underline shadow-1">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-laurel-soft text-laurel-ink"><Icon size={22} aria-hidden /></span>
        <span>
          <span className="block text-lg font-bold">{head}</span>
          <span className="mt-1 block text-ink-body">{body}</span>
          {extra}
        </span>
      </Link>
    </li>
  );
}

export function More() {
  const ref = useRef<HTMLDivElement>(null);
  const still = useStill();
  const [posted, setPosted] = useState(0); // 0 not yet; each replay bumps it so the post animates again
  useEffect(() => {
    const el = ref.current;
    if (!el || posted) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setPosted(1); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [posted]);
  const shown = still || posted > 0;

  return (
    <div className="grid gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <div ref={ref} className="wl-more rounded-xl border border-line bg-raised p-5 shadow-1" data-testid="welcome-brief">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-ink">{m.brief.head}</h3>
              <p className="mt-1 text-ink-body">{m.brief.body}</p>
            </div>
            {still ? null : (
              <button type="button" className="wl-undo shrink-0" style={{ animation: "none" }} onClick={() => setPosted((n) => n + 1)}><RotateCcw size={14} aria-hidden className="mr-1 inline" />{m.brief.again}</button>
            )}
          </div>
          <div className="wl-slack mt-4" aria-label={m.brief.label} role="img">
            <div className="wl-slack-head"><Hash size={14} aria-hidden />{m.brief.channel}<span className="wl-sample">{m.brief.sample}</span></div>
            <div key={posted} className="wl-slack-post" data-on={shown ? "" : undefined}>
              <span className="wl-slack-ava" aria-hidden>{m.brief.ava}</span>
              <div className="min-w-0">
                <p className="wl-slack-by"><b>{m.brief.bot}</b><span>{m.brief.app}</span><small>{m.brief.time}</small></p>
                <p className="wl-slack-title">{m.brief.post}</p>
                <div className="flex flex-wrap gap-1.5">{m.brief.counts.map((c, i) => <span key={c} className="wl-slack-chip" style={{ animationDelay: `${600 + i * 140}ms` }}>{c}</span>)}</div>
                <p className="wl-slack-note"><Lock size={12} aria-hidden />{m.brief.sealed}</p>
              </div>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Mail size={14} aria-hidden />{m.brief.mail}</p>
        </div>

        <div className="rounded-xl border border-line bg-raised p-5 shadow-1" data-testid="welcome-mcp">
          <h3 className="text-lg font-bold text-ink">{m.mcp.head}</h3>
          <p className="mt-1 text-ink-body">{m.mcp.body}</p>
          <div className="wl-dark wl-chat mt-4" role="img" aria-label={`${m.mcp.sample}. ${m.mcp.ask} ${m.mcp.answer}`}>
            <p className="wl-chat-head"><Sparkles size={13} aria-hidden />{m.mcp.app}<span className="wl-sample wl-sample-dark">{m.mcp.sample}</span></p>
            <p className="wl-chat-me">{m.mcp.ask}</p>
            <p className="wl-chat-tool"><Wrench size={12} aria-hidden />{m.mcp.tool}</p>
            <p className="wl-chat-bot">{m.mcp.answer}</p>
          </div>
        </div>
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        <Mini icon={Radio} head={m.room.head} body={m.room.body} href="/features#room" />
        <Mini icon={Gauge} head={m.roi.head} body={m.roi.body} href="/features#roi"
          extra={<span className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-ink"><span className="rounded-full border border-dashed border-laurel px-2 text-xs uppercase tracking-wider text-laurel-ink">{m.roi.sample}</span>{m.roi.value}</span>} />
        <Mini icon={CalendarClock} head={m.sources.head} body={m.sources.body} href="/features#sources" />
      </ul>

      <Link href="/features" className="wl-btn justify-self-start" data-testid="welcome-features">{m.all}<ArrowRight size={18} aria-hidden /></Link>
    </div>
  );
}
