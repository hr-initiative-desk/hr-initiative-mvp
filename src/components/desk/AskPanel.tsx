"use client";

// Ask the desk: plain questions answered from the shareable board (R6, never a sealed item) and your own waiting proposals.
// No model call and nothing leaves the browser; src/lib/ask/answer.ts drops anything sealed before it reads.
import { useState } from "react";
import { Bot, Send } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, Panel, fieldClass } from "@/ui/kit";
import { answer, type Answer } from "@/lib/ask/answer";
import { proposalProject, NO_PROJECT } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

export default function AskPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const [q, setQ] = useState("");
  const [out, setOut] = useState<{ q: string; a: Answer } | null>(null);
  const ask = (text: string) => {
    const t = text.trim();
    if (!t) return;
    // Same focus as the page: a picked project narrows both the board and the waiting list.
    const items = desk.project === null ? desk.shareableItems : desk.shareableItems.filter((i) => (i.project ?? NO_PROJECT) === desk.project);
    const props = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
    const waiting = props.map((p) => {
      const k = proposalProject(p, desk.meetings);
      return { title: p.data.title, project: k === NO_PROJECT ? null : k, sealed: p.data.sensitivity.level !== "standard" };
    });
    setOut({ q: t, a: answer(t, { items, waiting, now, all: desk.shareableItems }) });
    setQ("");
  };
  return (
    <Panel title={copy.ask.title} icon={Bot} meta={copy.ask.meta} id="ask">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="ask-in" className="sr-only">{copy.ask.label}</label>
        <input id="ask-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.ask.placeholder} autoComplete="off" maxLength={200} className={`${fieldClass} min-w-0 flex-1`} />
        <Button type="submit" variant="primary" icon={Send} disabled={!q.trim()}>{copy.ask.button}</Button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2">
        {copy.ask.suggestions.map((s) => (
          <li key={s}><button type="button" onClick={() => ask(s)} className="min-h-9 rounded-lg border border-line bg-stone px-3 text-sm font-semibold text-ink-body cursor-pointer transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:border-laurel active:bg-laurel-soft">{s}</button></li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-3">
        {out ? (
          <div className="rounded-lg border border-line bg-stone p-3.5">
            <p className="text-sm text-muted">&ldquo;{out.q}&rdquo;</p>
            <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ink"><Bot size={16} aria-hidden className="text-laurel" />{copy.ask.who}</p>
            <p className="mt-1 text-[15px] text-ink-body">{out.a.lead}</p>
            {out.a.lines.length ? (
              <ul className="mt-1.5 flex flex-col gap-1">
                {out.a.lines.slice(0, 10).map((l) => (
                  <li key={l.id} className="text-[15px] text-ink">{l.text}{l.note ? <span className="text-muted">, {l.note}</span> : null}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : <p className="text-xs text-muted">{copy.ask.note}</p>}
      </div>
    </Panel>
  );
}
