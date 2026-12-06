"use client";

// Feedback as a dialog over the page, opened from the footer's Feedback button or by visiting /feedback (which lands
// on Today with ?feedback=1). No backend: the note opens as a pre-filled issue on the public GitHub repo, honest about
// it being public. A native <dialog> gives the focus trap, Escape and an inert page for free; focus returns to the
// button that opened it.
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, MessageSquareHeart, X } from "lucide-react";
import { Button, Field, IconTile, fieldClass } from "@/ui/kit";
import { buildIssueUrl, type FeedbackKind } from "@/lib/feedback/issue";
import { legal } from "@/ui/copy/legal";

const f = legal.feedback;
const OPEN_EVENT = "hrid:feedback-open";
const PARAM = "feedback";

/** Opens the feedback dialog from anywhere. */
export function openFeedback() { window.dispatchEvent(new Event(OPEN_EVENT)); }

export default function FeedbackDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [subject, setSubject] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState("");

  const show = useCallback(() => { const d = ref.current; if (d && !d.open) { setMsg(""); d.showModal(); } }, []);

  // The deep link: /feedback redirects here with ?feedback=1, and any page opened with it shows the dialog.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has(PARAM)) show();
  }, [path, show]);
  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, [show]);

  const onClose = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has(PARAM)) { url.searchParams.delete(PARAM); window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !detail.trim()) { setMsg(f.needBoth); return; }
    window.open(buildIssueUrl(kind, subject, detail), "_blank", "noopener,noreferrer");
    setMsg(f.opened); setSubject(""); setDetail("");
  };

  return (
    <dialog ref={ref} aria-labelledby="feedback-title" aria-describedby="feedback-lede" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      data-testid="feedback-dialog"
      className="feedback-dialog m-auto max-h-[calc(100dvh-24px)] w-[min(620px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line-strong bg-raised p-0 text-ink shadow-2 backdrop:bg-[#16181C]/45">
      <div className="px-5 pt-5 pb-5 sm:px-6">
        <div className="mb-2 flex items-start gap-3">
          <IconTile icon={MessageSquareHeart} hue="clay" size="lg" className="mt-0.5" />
          <h2 id="feedback-title" className="min-w-0 flex-1 font-display text-2xl leading-tight font-bold">{f.title}<span className="text-laurel">.</span></h2>
          <Button variant="icon" size="sm" icon={X} aria-label={f.close} title={f.close} onClick={() => ref.current?.close()} />
        </div>
        <p id="feedback-lede" className="mb-4 text-sm text-muted">{f.lede}</p>
        <form onSubmit={submit} className="grid gap-4">
          <div role="group" aria-label={f.typeLabel} className="flex flex-wrap gap-2">
            {(Object.keys(f.types) as FeedbackKind[]).map((k) => (
              <Button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{f.types[k]}</Button>
            ))}
          </div>
          <Field label={f.subject} hint={f.subjectHint}><input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} className={fieldClass} /></Field>
          <Field label={f.detail} hint={f.detailHint}><textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={2000} rows={5} className={`${fieldClass} py-2`} /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" icon={ExternalLink}>{f.submit}</Button>
            <span className="text-sm text-muted">{f.publicNote}</span>
          </div>
          <p role="status" className="text-sm text-ink-body empty:hidden">{msg}</p>
        </form>
      </div>
    </dialog>
  );
}
