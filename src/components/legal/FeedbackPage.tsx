"use client";

// Feedback with no backend: the note opens as a pre-filled issue on the public GitHub repo. Honest about it being public.
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button, Field, PageHeader, Panel, fieldClass } from "@/ui/kit";
import { buildIssueUrl, type FeedbackKind } from "@/lib/feedback/issue";
import { legal } from "@/ui/copy/legal";

const f = legal.feedback;
export default function FeedbackPage() {
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [subject, setSubject] = useState("");
  const [detail, setDetail] = useState("");
  const [msg, setMsg] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !detail.trim()) { setMsg(f.needBoth); return; }
    window.open(buildIssueUrl(kind, subject, detail), "_blank", "noopener,noreferrer");
    setMsg(f.opened); setSubject(""); setDetail("");
  };
  return (
    <>
      <PageHeader title={f.title} subtitle={f.lede} />
      <Panel className="max-w-[78ch]">
        <form onSubmit={submit} className="grid gap-4">
          <div role="group" aria-label={f.typeLabel} className="flex flex-wrap gap-2">
            {(Object.keys(f.types) as FeedbackKind[]).map((k) => (
              <Button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{f.types[k]}</Button>
            ))}
          </div>
          <Field label={f.subject} hint={f.subjectHint}><input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} className={fieldClass} /></Field>
          <Field label={f.detail} hint={f.detailHint}><textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={2000} rows={6} className={`${fieldClass} py-2`} /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" icon={ExternalLink}>{f.submit}</Button>
            <span className="text-sm text-muted">{f.publicNote}</span>
          </div>
          <p role="status" className="text-sm text-ink-body empty:hidden">{msg}</p>
        </form>
      </Panel>
    </>
  );
}
