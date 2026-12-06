// The shared component kit. Every screen (and every teammate PR) builds from these, so the app stays one design.
// Rules (docs/DESIGN.md): no one-sided colored edges; emphasis is a tinted surface inside a full 1 px hairline;
// 12 px cards, 8 px controls, 2 px chips; Lucide icons at 18 px; category color always sits next to a text label.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { copy } from "@/ui/copy";
import { CountUp } from "./CountUp";

export { CountUp };
export { ProgressRing } from "./ProgressRing";
export { DrawnCheck } from "./DrawnCheck";
export { RunProgress, RunWhile, useRun, type RunView, type RunState } from "./RunProgress";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Page header: Cinzel title with the laurel full stop ---------- */
export function PageHeader({ title, subtitle, actions, afterTitle }: { title: string; subtitle?: ReactNode; actions?: ReactNode; afterTitle?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-display text-[clamp(30px,3.2vw,42px)] font-bold leading-[1.05] tracking-[-0.01em] text-ink">
            {title}<span className="text-laurel">.</span>
          </h1>
          {afterTitle}
        </div>
        {subtitle ? <p className="mt-2 max-w-[68ch] text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/* ---------- Icon tiles: a warm tinted tile per panel, with a leaf that sprouts on hover (Sprig theme) ---------- */
/** Hues reuse the workstream tint pairs, so every tile has a tested light and dark ink on its fill. */
export type Hue = "leaf" | "sun" | "sky" | "plum" | "clay" | "iris" | "moss" | "rose";
/** Which hue each panel wears, by its id. Panels not listed are leaf green; sealed panels are rose. */
export const PANEL_HUE: Record<string, Hue> = {
  ask: "leaf", brief: "sun", "brief-email": "sun", "brief-slack": "sun", projects: "moss", "project-goal": "moss",
  followups: "clay", docs: "sky", waiting: "leaf", "needs-person": "clay", yours: "iris", "ai-activity": "sky",
  insights: "plum", web: "plum", "meeting-sources": "sky", sources: "sky", connect: "iris", consent: "iris",
  usage: "sun", team: "plum", invite: "plum", join: "plum", "ai-rules": "leaf", "ai-levels": "leaf", areas: "moss",
  history: "iris", "project-next": "leaf", "project-lanes": "moss", "project-stuck": "clay", "project-people": "plum",
  load: "plum", "top-three": "sun", demo: "sun", session: "iris",
};

/** A small leaf, Sprig's mark. Decorative only. */
export function Leaf({ className, style, ...data }: { className?: string; style?: CSSProperties; [k: `data-${string}`]: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden focusable="false" className={className} style={style} {...data}>
      <path d="M2 14C2 7 6.5 2.5 14 2c-.5 7.5-5 12-12 12Z" fill="currentColor" />
      <path d="M2.6 13.4 9.5 6.5" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

export function IconTile({ icon: Icon, hue = "leaf", size = "md", className }: { icon: LucideIcon; hue?: Hue; size?: "md" | "lg"; className?: string }) {
  return (
    <span data-hue={hue} data-size={size} className={cx("icon-tile", className)} aria-hidden>
      <Icon size={size === "lg" ? 18 : 16} className="icon-tile-glyph" strokeWidth={2.1} />
      <Leaf className="icon-tile-leaf" />
    </span>
  );
}

/* ---------- Panel: the card every region sits in ---------- */
/** id names the heading (`<id>-title`); domId, when set, is the panel's own element id, so a landing (src/lib/land) can find it. */
/** tip, when set, sits after the heading (outside it, so the heading's name stays the title): a HelpTip. */
export function Panel({ title, icon: Icon, meta, children, tone, className, id, domId, hue, tip, as: As = "section" }: {
  title?: ReactNode; icon?: LucideIcon; meta?: ReactNode; children: ReactNode; tone?: "sealed"; className?: string; id?: string; domId?: string; hue?: Hue; tip?: ReactNode; as?: "section" | "div";
}) {
  const tileHue: Hue = hue ?? (tone === "sealed" ? "rose" : (id && PANEL_HUE[id]) || "leaf");
  return (
    <As id={domId} aria-labelledby={id && title ? `${id}-title` : undefined} className={cx(
      "panel-host min-w-0 rounded-xl border px-5 py-[18px] shadow-1",
      tone === "sealed" ? "border-porphyry-line bg-porphyry-soft" : "border-line bg-raised",
      className,
    )}>
      {title ? (() => {
        const h = (
          <h2 id={id ? `${id}-title` : undefined} className={cx("flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[1.0625rem] font-bold text-ink", tip ? "min-w-0 flex-1" : "mb-3")}>
            {Icon ? <IconTile icon={Icon} hue={tileHue} /> : null}
            <span className="min-w-0 break-words">{title}</span>
            {meta ? <small className="ml-auto min-w-0 text-right text-sm font-medium text-muted">{meta}</small> : null}
          </h2>
        );
        return tip ? <div className="mb-3 flex items-center gap-2">{h}{tip}</div> : h;
      })() : null}
      {children}
    </As>
  );
}

/* ---------- Chips: 2 px, tinted fill, text always present ---------- */
export type ChipTone = "neutral" | "warn" | "danger" | "ok" | "seal" | "laurel";
const CHIP: Record<ChipTone, string> = {
  neutral: "bg-stone text-ink-body",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  ok: "bg-ok-soft text-ok",
  seal: "bg-porphyry-soft text-porphyry",
  laurel: "bg-laurel-soft text-laurel-ink",
};
export function Chip({ tone = "neutral", icon: Icon, children, className }: { tone?: ChipTone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span data-chip className={cx("inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 text-[0.8125rem] font-semibold leading-[22px]", CHIP[tone], className)}>
      {Icon ? <Icon size={13} aria-hidden className="shrink-0" /> : null}
      {/* Plain text truncates with an ellipsis inside a narrow card; mixed content (a status dot and words) keeps its own gap. */}
      {typeof children === "string" || typeof children === "number" ? <span className="min-w-0 truncate">{children}</span> : children}
    </span>
  );
}

export type HrFn = keyof typeof copy.functions;
const FN: Record<HrFn, string> = {
  TA: "bg-w-ta text-w-ta-ink", ON: "bg-w-on text-w-on-ink", TR: "bg-w-tr text-w-tr-ink", PY: "bg-w-py text-w-py-ink", PD: "bg-w-pd text-w-pd-ink",
  ER: "bg-w-er text-w-er-ink", EX: "bg-w-ex text-w-ex-ink", OPS: "bg-w-ops text-w-ops-ink", OFF: "bg-w-off text-w-off-ink",
};
export const FN_MARK: Record<HrFn, string> = {
  TA: "bg-w-ta-mark", ON: "bg-w-on-mark", TR: "bg-w-tr-mark", PY: "bg-w-py-mark", PD: "bg-w-pd-mark", ER: "bg-w-er-mark", EX: "bg-w-ex-mark", OPS: "bg-w-ops-mark", OFF: "bg-w-off-mark",
};
export const isFn = (f: string): f is HrFn => f in FN;
/** The words for an area: a built-in code's name, or a custom area's own name. */
export const areaName = (fn: string) => (isFn(fn) ? copy.functions[fn] : fn);

/** Area picker: the nine built-in areas, then the desk's own. A value not in either list (an area that was removed) stays shown. */
export function AreaSelect({ value, custom, onChange, id, disabled }: { value: string; custom: readonly string[]; onChange: (v: string) => void; id?: string; disabled?: boolean }) {
  const builtIn = Object.keys(FN) as HrFn[];
  const orphan = !isFn(value) && !custom.includes(value);
  return (
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={fieldClass}>
      <optgroup label={copy.areas.builtIn}>{builtIn.map((f) => <option key={f} value={f}>{copy.functions[f]}</option>)}</optgroup>
      {custom.length || orphan ? (
        <optgroup label={copy.areas.custom}>
          {custom.map((a) => <option key={a} value={a}>{a}</option>)}
          {orphan ? <option value={value} disabled>{value}</option> : null}
        </optgroup>
      ) : null}
    </select>
  );
}

export function FunctionChip({ fn }: { fn: string }) {
  if (!isFn(fn)) return <Chip>{fn}</Chip>;
  return <span title={copy.functions[fn]} className={cx("inline-block max-w-full truncate align-middle rounded-[2px] px-2.5 text-[0.8125rem] font-semibold leading-[22px]", FN[fn])}>{copy.functions[fn]}</span>;
}

/* ---------- Buttons: ink primary, hairline quiet, 40 px square icon ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "icon" | "ghost"; icon?: LucideIcon; size?: "md" | "sm" };
export function Button({ variant = "quiet", icon: Icon, size = "md", className, children, type = "button", ...rest }: BtnProps) {
  // States (Mo's bar): rest, hover (one step darker fill), pressed (two steps), focus (2 px laurel ring from globals), disabled (faded, no hover),
  // and toggles (aria-pressed: laurel-soft fill inside a full laurel hairline). No lift, no glow.
  const base = "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:cursor-default disabled:opacity-45 aria-pressed:border-laurel aria-pressed:bg-laurel-soft aria-pressed:text-laurel-ink";
  const sz = variant === "icon" ? (size === "sm" ? "size-9" : "size-10") : size === "sm" ? "min-h-9 px-3 text-sm" : "min-h-10 px-3.5 text-[0.9375rem]";
  const v = {
    primary: "border-ink bg-ink text-surface hover:border-laurel-ink hover:bg-laurel-ink active:border-ink active:bg-ink/80",
    quiet: "border-line-strong bg-raised text-ink hover:border-muted hover:bg-stone active:bg-stone-2",
    icon: "border-line-strong bg-raised text-ink hover:border-muted hover:bg-stone active:bg-stone-2",
    ghost: "border-transparent bg-transparent text-ink hover:border-line hover:bg-stone active:bg-stone-2",
  }[variant];
  return (
    <button type={type} className={cx(base, sz, v, className)} {...rest}>
      {Icon ? <Icon size={size === "sm" ? 16 : 18} aria-hidden /> : null}
      {children}
    </button>
  );
}

/* ---------- Form fields ---------- */
export const fieldClass = "min-h-10 w-full min-w-0 rounded-lg border border-line-strong bg-raised px-3 text-[0.9375rem] text-ink transition-colors duration-150 placeholder:text-muted hover:border-muted focus-visible:border-laurel disabled:cursor-default disabled:opacity-45 disabled:hover:border-line-strong";
/** Selects share the field look, with a pointer so they read as pickable. */
export const selectClass = `${fieldClass} cursor-pointer pr-8`;
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-medium text-muted">
      {label}
      {children}
      {hint ? <span className="text-xs font-normal">{hint}</span> : null}
    </label>
  );
}

/* ---------- Rows: list inside a panel, hairline between ---------- */
export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="flex flex-col [&>li+li]:border-t [&>li+li]:border-line">{children}</ul>;
}
export function Row({ title, meta, actions, children }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3 first:pt-1">
      <div className="min-w-[min(100%,12rem)] flex-1">
        <p className="font-semibold leading-snug text-ink">{title}</p>
        {meta ? <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted">{meta}</div> : null}
        {children}
      </div>
      {actions ? <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div> : null}
    </li>
  );
}

/* ---------- Quote from the notes ---------- */
export function Quote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="flex gap-2.5 rounded-lg border border-line bg-stone px-3 py-2.5 text-[0.9375rem] text-ink-body">
      <span aria-hidden className="mt-0.5 font-display text-lg leading-none text-muted">&ldquo;</span>
      <span><span className="sr-only">{copy.desk.quote}: </span>{children}</span>
    </blockquote>
  );
}

/* ---------- Stat tile ---------- */
export function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="rounded-lg border border-line bg-stone px-3 py-2.5">
      <b className="block text-[1.625rem] leading-[1.1] text-ink tabular-nums">{typeof value === "number" ? <CountUp value={value} /> : value}</b>
      <span className="text-[0.8125rem] text-muted">{label}</span>
    </div>
  );
}

/* ---------- Empty state ---------- */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line-strong bg-stone p-4 text-sm text-muted">{children}</p>;
}

/* ---------- Pending: data on its way. Same footprint as Empty, solid border, a soft pulse (still under reduced motion) ---------- */
/** While data is on its way: the words, then ghost rows shaped like the cards that are coming (a Builder Journal port),
 *  so the panel keeps its size and the page does not jump when the cards land. rows={0} keeps just the line. */
export function Pending({ children, rows = 2 }: { children: ReactNode; rows?: number }) {
  return (
    <div role="status" className="rounded-lg border border-line bg-stone p-4 text-sm text-muted">
      <p><span aria-hidden className="mr-2 inline-block size-2 rounded-full bg-line-strong motion-safe:animate-pulse" />{children}</p>
      {rows > 0 ? (
        <div aria-hidden data-testid="pending-ghosts" className="mt-3 grid gap-2">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
              <span className="size-7 shrink-0 rounded-full bg-stone-2 motion-safe:animate-pulse" />
              <span className="grid flex-1 gap-1.5">
                <span className="h-3 rounded-[2px] bg-stone-2 motion-safe:animate-pulse" style={{ width: `${Math.max(30, 72 - i * 14)}%` }} />
                <span className="h-2.5 rounded-[2px] bg-stone-2 motion-safe:animate-pulse" style={{ width: `${Math.max(20, 44 - i * 8)}%` }} />
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Progress bar: segments by share ---------- */
export function Progress({ parts, label, total: of }: { parts: { value: number; className?: string; color?: string }[]; label: string; total?: number }) {
  const total = of ?? (parts.reduce((a, p) => a + p.value, 0) || 1);
  return (
    <div role="img" aria-label={label} className="mt-2 flex h-2 overflow-hidden rounded-[2px] bg-stone-2">
      {parts.map((p, i) => <i key={i} data-bar className={cx("block h-full", p.className)} style={{ width: `${(p.value / total) * 100}%`, ...(p.color ? { background: p.color } : {}) }} />)}
    </div>
  );
}
