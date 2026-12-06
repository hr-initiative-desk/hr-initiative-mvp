"use client";

// A helper tip: a small "?" beside a complex control (never inside its button or label) that opens a short how-to with
// numbered steps and a link to the full guide on /guides. Hover, keyboard focus or a tap opens it; moving away, Escape,
// or a press elsewhere closes it. Hover handlers sit on the wrapper, so the pointer can travel onto the note without it
// closing (WCAG 1.4.13: hoverable, dismissable, persistent). One tip is open at a time. The note is measured after it
// opens and kept 16 px inside the window, so it never runs off an edge or under the rail. It renders in place (not in a
// portal), so Tab moves from the "?" straight into the note's link. Copy: src/ui/copy/helpTips.ts.
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, CircleHelp } from "lucide-react";
import { helpTips, type TipKey } from "@/ui/copy/helpTips";

let closeOpen: (() => void) | null = null;
const MARGIN = 16;
const WIDTH = 320;

export function HelpTip({ tip, onRail = false, className = "" }: { tip: TipKey; onRail?: boolean; className?: string }) {
  const t = helpTips.tips[tip];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const close = useRef(() => setOpen(false));
  // Hover and focus open the note a moment before the click lands; a click right after that keeps it open.
  const openedAt = useRef(0);

  const show = () => {
    if (leave.current) clearTimeout(leave.current);
    if (closeOpen && closeOpen !== close.current) closeOpen();
    closeOpen = close.current;
    if (!open) openedAt.current = Date.now();
    setOpen(true);
  };
  const hideSoon = () => {
    if (leave.current) clearTimeout(leave.current);
    leave.current = setTimeout(() => setOpen(false), 160);
  };

  // Place the note under the "?" (or above it when there is no room below), pulled inside the window's margins.
  useLayoutEffect(() => {
    if (!open || !btn.current) { setPos(null); return; }
    const place = () => {
      const b = btn.current!.getBoundingClientRect();
      const w = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
      const h = note.current?.offsetHeight ?? 260;
      let left = b.left + b.width / 2 - w / 2;
      left = Math.max(MARGIN, Math.min(left, window.innerWidth - MARGIN - w));
      const below = b.bottom + 8;
      const up = below + h > window.innerHeight - MARGIN && b.top - 8 - h > MARGIN;
      setPos({ left: Math.round(left), top: Math.round(up ? b.top - 8 - h : below), up });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      if (wrap.current?.contains(document.activeElement)) btn.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    const closer = close.current;
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      if (closeOpen === closer) closeOpen = null;
    };
  }, [open]);
  useEffect(() => () => { if (leave.current) clearTimeout(leave.current); }, []);

  return (
    <span
      ref={wrap}
      className={`relative inline-flex ${className}`}
      data-help-tip={tip}
      onMouseEnter={show}
      onMouseLeave={hideSoon}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node)) hideSoon(); }}
    >
      <button
        ref={btn}
        type="button"
        aria-label={helpTips.open(t.title)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onFocus={show}
        onClick={() => (open && Date.now() - openedAt.current > 400 ? setOpen(false) : show())}
        className={`help-tip-btn grid size-7 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors duration-150 ${onRail
          ? "border-[#2E3239] text-on-rail-muted hover:border-rail-line hover:bg-rail-hover hover:text-on-rail aria-expanded:border-rail-line aria-expanded:bg-rail-sel aria-expanded:text-on-rail"
          : "border-line-strong bg-raised text-muted hover:border-muted hover:bg-stone hover:text-ink aria-expanded:border-ai-mark aria-expanded:bg-ai aria-expanded:text-ai-ink"}`}
      >
        <CircleHelp size={15} aria-hidden />
      </button>
      {open ? (
        <div
          ref={note}
          id={id}
          role="group"
          aria-label={t.title}
          data-up={pos?.up ? "" : undefined}
          className="help-tip-note fixed z-[90] rounded-xl border border-line bg-raised p-4 text-left shadow-2"
          style={{ width: `min(${WIDTH}px, calc(100vw - ${MARGIN * 2}px))`, left: pos?.left ?? -9999, top: pos?.top ?? -9999, visibility: pos ? "visible" : "hidden" }}
        >
          <p className="font-bold text-ink">{t.title}</p>
          <p className="mt-1 text-sm text-ink-body">{t.body}</p>
          <ol aria-label={helpTips.stepsLabel} className="mt-3 flex flex-col gap-2">
            {t.steps.map((s, i) => (
              <li key={i} className="help-tip-step grid grid-cols-[22px_minmax(0,1fr)] gap-2 text-sm text-ink-body" style={{ animationDelay: `${60 + i * 45}ms` }}>
                <span aria-hidden className="grid size-[22px] place-items-center rounded-full border border-ai-mark bg-ai text-xs font-bold text-ai-ink">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
          <Link
            href={`/guides#${t.guide}`}
            onClick={() => setOpen(false)}
            className="group mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-laurel-ink underline-offset-4 hover:underline"
          >
            {helpTips.readGuide}
            <ArrowRight size={15} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        </div>
      ) : null}
    </span>
  );
}
