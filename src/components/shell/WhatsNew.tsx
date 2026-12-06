"use client";

// What's new: a dialog of dated highlights, opened from the version chip in the rail or the footer link. Ported from
// Builder Journal's version badge and release history, fitted to the desk: a native <dialog> (focus trap, Escape and
// an inert page for free, like Feedback), a day by day timeline, and a link to the full changelog on GitHub.
import { useCallback, useEffect, useRef } from "react";
import { ExternalLink, Rocket, X } from "lucide-react";
import { Button, IconTile } from "@/ui/kit";
import { whatsNew as w } from "@/ui/copy/whatsNew";
import { REPO } from "@/ui/copy/legal";

const OPEN_EVENT = "hrid:whats-new-open";

/** Opens the What's new dialog from anywhere. */
export function openWhatsNew() { window.dispatchEvent(new Event(OPEN_EVENT)); }

export default function WhatsNew() {
  const ref = useRef<HTMLDialogElement>(null);
  const show = useCallback(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, [show]);

  return (
    <dialog ref={ref} aria-labelledby="whats-new-title" aria-describedby="whats-new-lede"
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      data-testid="whats-new"
      className="feedback-dialog m-auto max-h-[calc(100dvh-24px)] w-[min(620px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line-strong bg-raised p-0 text-ink shadow-2 backdrop:bg-[#16181C]/45">
      <div className="px-5 pt-5 pb-5 sm:px-6">
        <div className="mb-2 flex items-start gap-3">
          <IconTile icon={Rocket} hue="sun" size="lg" className="mt-0.5" />
          <h2 id="whats-new-title" className="min-w-0 flex-1 font-display text-2xl leading-tight font-bold">{w.title}<span className="text-laurel">.</span></h2>
          <Button variant="icon" size="sm" icon={X} aria-label={w.close} title={w.close} onClick={() => ref.current?.close()} />
        </div>
        <p id="whats-new-lede" className="mb-5 text-sm text-muted">{w.lede}</p>
        <ol className="grid gap-5">
          {w.days.map((d) => (
            <li key={d.date} className="relative pl-5">
              {/* The timeline: a hairline down the left with a dot per day. Both sides drawn, never a one sided edge on a card. */}
              <span aria-hidden className="absolute top-2 bottom-0 left-[5px] w-px bg-line" />
              <span aria-hidden className="absolute top-[7px] left-0 size-[11px] rounded-full border-2 border-laurel bg-raised" />
              <h3 className="mb-2 text-sm font-semibold text-ink"><time dateTime={d.date}>{d.label}</time></h3>
              <ul className="grid gap-1.5">
                {d.items.map((item) => (
                  <li key={item} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-body">{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <a href={`${REPO}/blob/main/docs/CHANGELOG.md`} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-2 hover:text-laurel-ink">
          {w.full}<ExternalLink size={14} aria-hidden />
        </a>
      </div>
    </dialog>
  );
}
