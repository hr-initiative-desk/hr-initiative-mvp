"use client";

// Accessibility, at the top of the shell: text size (scales every rem on the page) and the light or dark theme.
// A small popover in the light surface, so it reads the same over the ink rail and the phone top bar.
// Every choice shows as a filled, outlined pick plus a check and its words, never color alone.
import { useEffect, useId, useRef, useState } from "react";
import { Accessibility, Check, Moon, Sun, X } from "lucide-react";
import { useMode } from "@/components/shell/useMode";
import { TEXT_SIZES, useTextSize } from "@/components/shell/useTextSize";
import { TONES, useTone } from "@/components/shell/useTone";
import { a11y } from "@/ui/copy/a11y";
import { copy } from "@/ui/copy";

const pick = (on: boolean) =>
  `flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1.5 text-center transition-colors duration-150 ${
    on ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-line-strong bg-raised text-ink hover:border-muted hover:bg-stone active:bg-stone-2"
  }`;

export default function A11yMenu({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  // In the rail the menu is wider than the rail, which scrolls and would clip it: place it fixed beside the button.
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [size, setSize] = useTextSize();
  const [mode, toggleMode] = useMode();
  const [tone, setTone] = useTone();
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const modeName = mode === "dark" ? copy.theme.labelDark : copy.theme.labelLight;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    // The rail menu is placed once when it opens: a resize or a scroll outside it closes it instead of leaving it adrift.
    // The rail is sticky, so only its own scroll can move the button; the page scrolling under it does not.
    const drift = () => setOpen(false);
    const rail = compact ? null : btn.current?.closest("aside");
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", drift);
    rail?.addEventListener("scroll", drift);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); window.removeEventListener("resize", drift); rail?.removeEventListener("scroll", drift); };
  }, [open, compact]);

  return (
    <div ref={box} className={compact ? "relative" : "relative w-full"}>
      <button ref={btn} type="button" aria-expanded={open} aria-controls={id} onClick={() => {
          if (!open && btn.current) { const r = btn.current.getBoundingClientRect(); const w = Math.min(19 * parseFloat(getComputedStyle(document.documentElement).fontSize), window.innerWidth - 16); /* the menu is 19rem, and rem grows with the text size */ setAt({ left: compact ? Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) - r.left : r.left, top: r.bottom + 8 }); }
          setOpen(!open);
        }}
        aria-label={compact ? a11y.buttonLabel(size, modeName ?? "", tone === "standard" ? "" : a11y.tone[tone]) : undefined} title={a11y.button}
        className={compact
          ? "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted transition-colors duration-150 hover:bg-rail-hover hover:text-on-rail active:bg-rail-sel aria-expanded:border-rail-line aria-expanded:bg-rail-sel aria-expanded:text-on-rail"
          : "flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#2E3239] px-2.5 text-sm text-on-rail-muted transition-colors duration-150 hover:bg-rail-hover hover:text-on-rail active:bg-rail-sel aria-expanded:border-rail-line aria-expanded:bg-rail-sel aria-expanded:text-on-rail"}>
        <Accessibility size={16} aria-hidden />
        {compact ? null : <><span>{a11y.button}</span> <span className="ml-auto rounded border border-[#3A3D44] px-1.5 text-xs tabular-nums">{size}%</span></>}
      </button>
      {open ? (
        <div id={id} role="dialog" aria-label={a11y.title} style={at ? (compact ? { left: at.left } : { left: at.left, top: at.top }) : undefined}
          className={`${compact ? "absolute mt-2" : "fixed"} z-50 w-[19rem] max-w-[calc(100vw-16px)] rounded-xl border border-line-strong bg-raised p-4 text-ink shadow-2 motion-safe:animate-[fadein_.12s_ease-out_both]`}>
          <div className="flex items-center gap-2">
            <Accessibility size={18} aria-hidden className="text-muted" />
            <h2 className="font-bold">{a11y.title}</h2>
            <button type="button" onClick={() => { setOpen(false); btn.current?.focus(); }} aria-label={a11y.close}
              className="ml-auto inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-stone hover:text-ink active:bg-stone-2"><X size={16} aria-hidden /></button>
          </div>
          <p className="mt-3 text-sm font-semibold">{a11y.textSize}</p>
          <div role="group" aria-label={a11y.textSize} className="mt-1.5 grid grid-cols-4 gap-1.5">
            {TEXT_SIZES.map((s) => (
              <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={pick(size === s)} title={a11y.sizeName(s)}>
                <span aria-hidden className="font-bold leading-none" style={{ fontSize: `${s * 0.15}px` }}>A</span>
                <span className="flex items-center gap-0.5 text-xs font-semibold tabular-nums">{size === s ? <Check size={12} aria-hidden /> : null}{s}%</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted">{a11y.textHint}</p>
          <p className="mt-3 text-sm font-semibold">{a11y.theme}</p>
          <div role="group" aria-label={a11y.theme} className="mt-1.5 grid grid-cols-2 gap-1.5">
            {(["light", "dark"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { if (mode !== m) toggleMode(); }}
                className={`${pick(mode === m)} !flex-row gap-2 text-sm font-semibold`}>
                {m === "light" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
                {m === "light" ? copy.theme.labelLight : copy.theme.labelDark}
                {mode === m ? <Check size={14} aria-hidden /> : null}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm font-semibold">{a11y.colors}</p>
          <div role="group" aria-label={a11y.colors} className="mt-1.5 grid grid-cols-3 gap-1.5">
            {TONES.map((t) => (
              <button key={t} type="button" aria-pressed={tone === t} onClick={() => setTone(t)} className={pick(tone === t)}>
                <span className="flex items-center gap-0.5 text-sm font-semibold">{tone === t ? <Check size={12} aria-hidden /> : null}{a11y.tone[t]}</span>
                <span className="text-xs text-muted">{a11y.toneNote[t]}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted">{a11y.colorsHint}</p>
        </div>
      ) : null}
    </div>
  );
}
