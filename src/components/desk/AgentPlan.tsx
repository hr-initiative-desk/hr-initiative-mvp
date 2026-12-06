"use client";

// The agent's plan inside the Desk box: what it looked at, the steps it proposes, and check-in drafts. At Suggest and Fill in every
// step waits for a person's yes (one by one, or "Approve all" as one explicit click). At Line up the heat map (src/lib/agentic/risk.ts,
// agentStep: one shared card, one-click undo, low) lets the desk apply its moves and links by itself, with Undo all right there.
// Drafts are always copied and sent by a person. Cards are found by the id frozen
// when the run started, so a later board change can never point an approval at a different card.
import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, ClipboardCopy, Mail, Undo2, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useAgentic } from "@/components/desk/useAgentic";
import { ACTIONS, band, gate } from "@/lib/agentic/risk";
import type { Action, Finish } from "@/lib/agent/tools";
import type { Item, ItemStatus } from "@/lib/data/types";
import { Button, Chip, Quote } from "@/ui/kit";
import { scanSensitivity } from "@/lib/sensitivity";
import { mailtoHref, touchesSensitive } from "@/lib/followups/rules";
import { followups as fu } from "@/ui/copy/followups";
import { copy } from "@/ui/copy";

export type Step = { tool: string; args: Record<string, unknown>; count: number };
export type Run = { goal: string; by: "claude" | "openai" | "local"; steps: Step[]; finish: Finish; dropped: number; cards: Map<string, { id: string; title: string }> };
type St = "done" | "skipped" | "busy" | "changed" | "failed";
const laneName = (s: ItemStatus) => (s === "in_progress" ? copy.lanes.inProgress : s === "done" ? copy.lanes.done : copy.lanes.open);

export default function AgentPlan({ run }: { run: Run }) {
  const desk = useDesk();
  const a = copy.agent;
  const [state, setState] = useState<Record<number, St>>({});
  const [all, setAll] = useState<"idle" | "busy" | "undoing" | { n: number; undo: number; undone?: number }>("idle");
  const [copied, setCopied] = useState<number | null>(null);
  const busyRef = useRef(new Set<number>());
  /** What each approved change replaced, so "Undo all" can put every card back (as new history events, never an erase). */
  const before = useRef(new Map<number, { id: string; status?: ItemStatus; waitsOn?: string | null }>());
  const statusRef = useRef<HTMLParagraphElement>(null);
  const { level, loaded } = useAgentic();
  /** True once Line up has applied this run's steps by itself. */
  const [auto, setAuto] = useState(false);
  const autoStarted = useRef(false);
  useEffect(() => { if (typeof all === "object") statusRef.current?.focus(); }, [all]);

  const label = (x: Action) => (x.kind === "move" ? a.moveTo(laneName(x.to)) : x.kind === "link" ? a.link(run.cards.get(x.waitsOn)?.title ?? "") : a.open);
  /** The card as it is now, found by the id frozen at run time. Gone, sealed, retitled or now carrying sensitive notes: do nothing. */
  const current = (ref: string): Item | null => {
    const c = run.cards.get(ref);
    const now = c ? desk.shareableItems.find((i) => i.id === c.id) : undefined;
    return now && now.sealed === false && now.title === c!.title && !touchesSensitive(now) ? now : null;
  };
  const approve = async (k: number, x: Action): Promise<boolean> => {
    if (busyRef.current.has(k)) return false;
    const item = current(x.ref);
    const other = x.kind === "link" ? current(x.waitsOn) : null;
    if (!item || (x.kind === "link" && !other)) { setState((s) => ({ ...s, [k]: "changed" })); return false; }
    busyRef.current.add(k);
    setState((s) => ({ ...s, [k]: "busy" }));
    let ok = true;
    try {
      if (x.kind === "move") {
        // Already in that lane: nothing to change, and nothing to undo later.
        if (item.status !== x.to) { before.current.set(k, { id: item.id, status: item.status }); ok = (await desk.move(item, x.to)) === true; }
      } else if (x.kind === "link") { before.current.set(k, { id: item.id, waitsOn: item.waitsOn ?? null }); ok = (await desk.link(item, other!.id)) === true; }
      else desk.openItem(item.id);
    } catch { ok = false; }
    if (!ok) before.current.delete(k);
    busyRef.current.delete(k);
    setState((s) => ({ ...s, [k]: ok ? "done" : "failed" }));
    return ok;
  };
  // "Approve all" covers the changes still waiting (moves and links). Opening a card is a place to go, not a change, so it stays a click.
  const waiting = run.finish.actions.map((x, k) => ({ x, k })).filter(({ x, k }) => x.kind !== "open" && (state[k] === undefined || state[k] === "failed"));
  const approveAll = async () => {
    if (all === "busy" || all === "undoing") return;
    before.current.clear();
    setAll("busy");
    let n = 0;
    for (const { x, k } of waiting) if (await approve(k, x)) n++;
    setAll({ n, undo: before.current.size });
  };
  // Line up: apply the waiting moves and links once, when the run arrives and the person's level is known.
  useEffect(() => {
    // Decided once, at the first render with the person's level: a plan shown at Suggest or Fill in never applies later
    // because the dial moved, and nothing the person already approved by hand is redone.
    if (autoStarted.current || !loaded) return;
    autoStarted.current = true;
    if (gate(level, band(ACTIONS.agentStep)) !== "auto" || !waiting.length) return;
    queueMicrotask(() => { setAuto(true); void approveAll(); });
  });
  const undoAll = async () => {
    if (typeof all !== "object") return;
    setAll("undoing");
    let undone = 0;
    for (const [k, b] of [...before.current.entries()].reverse()) {
      const item = desk.shareableItems.find((i) => i.id === b.id && i.sealed === false);
      if (!item) continue;
      try {
        const ok = b.status !== undefined ? (await desk.move(item, b.status)) === true : (await desk.link(item, b.waitsOn ?? null)) === true;
        if (ok) { undone++; before.current.delete(k); setState((s) => { const n = { ...s }; delete n[k]; return n; }); }
      } catch { /* the board shows why */ }
    }
    setAll({ n: 0, undo: before.current.size, undone });
  };

  return (
    <div className="flex flex-col gap-4" data-testid="agent-run">
      <p className="text-[0.9375rem] text-ink motion-safe:animate-[fadein_.3s_ease-out_both]">{run.finish.summary || a.nothing}</p>

      {run.finish.actions.length ? (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">{a.actionsTitle}</h3>
            {waiting.length >= 2 && typeof all !== "object" ? (
              <Button size="sm" icon={CheckCheck} className="ml-auto" disabled={all === "busy" || all === "undoing"} onClick={() => void approveAll()} data-testid="approve-all">
                {all === "busy" ? copy.deskBox.approvingAll : copy.deskBox.approveAll(waiting.length)}
              </Button>
            ) : null}
            {typeof all === "object" && all.n > 0 && all.undo > 0 ? (
              <Button size="sm" variant="ghost" icon={Undo2} className="ml-auto" onClick={() => void undoAll()} data-testid="undo-all">{copy.deskBox.undoAll(all.undo)}</Button>
            ) : all === "undoing" ? <span className="ml-auto text-sm text-muted">{copy.deskBox.undoing}</span> : null}
          </div>
          <p ref={statusRef} tabIndex={-1} role="status" className="mt-1 text-sm text-ok outline-none empty:hidden">
            {typeof all === "object" ? (all.undone !== undefined ? copy.deskBox.undone(all.undone) : all.n > 0 ? (auto ? copy.deskBox.autoDone(all.n) : copy.deskBox.allDone(all.n)) : "") : ""}
          </p>
          <ul className="mt-1.5 flex flex-col gap-2">
            {run.finish.actions.map((x, k) => {
              const c = run.cards.get(x.ref); const st = state[k];
              return (
                <li key={k} className="rounded-lg border border-line bg-raised p-3 motion-safe:animate-[fadein_.3s_ease-out_both]" style={{ animationDelay: `${120 + k * 70}ms` }} data-testid="agent-action">
                  <p className="font-semibold text-ink">{c?.title}</p>
                  <p className="mt-0.5 text-sm text-ink-body"><b className="font-semibold">{label(x)}.</b> {x.why}</p>
                  <div className="mt-2 flex items-center gap-2">
                    {st === "done" ? <Chip tone="ok" icon={Check} className="desk-pop">{a.done}</Chip> : st === "skipped" ? <><Chip icon={X}>{a.skipped}</Chip><Button size="sm" variant="ghost" icon={Undo2} aria-label={a.undoSkipFor(c?.title ?? "")} onClick={() => setState((s) => { const n = { ...s }; delete n[k]; return n; })}>{a.undoSkip}</Button></> : st === "changed" ? <Chip tone="warn">{a.changed}</Chip> : (
                      <>
                        <Button size="sm" variant="primary" icon={Check} disabled={st === "busy" || all === "busy" || all === "undoing"} aria-label={a.approveFor(c?.title ?? "")} onClick={() => void approve(k, x)}>{a.approve}</Button>
                        <Button size="sm" variant="ghost" icon={X} disabled={st === "busy" || all === "busy" || all === "undoing"} aria-label={a.skipFor(c?.title ?? "")} onClick={() => setState((s) => ({ ...s, [k]: "skipped" }))}>{a.skip}</Button>
                        {st === "failed" ? <span role="status" className="text-sm text-warn">{a.notSaved}</span> : null}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {run.finish.drafts.length ? (
        <div>
          <h3 className="text-sm font-bold text-ink">{a.draftsTitle}</h3>
          <ul className="mt-1.5 flex flex-col gap-2">
            {run.finish.drafts.map((d, k) => {
              // Every draft quotes the notes of the cards it is about (shareable cards only, and only quotes the net clears).
              const quotes = d.about.map((r) => run.cards.get(r)).map((c) => (c ? desk.shareableItems.find((i) => i.id === c.id && i.sealed === false)?.sourceQuote?.trim() : undefined))
                .filter((q): q is string => !!q && scanSensitivity(q).categories.length === 0);
              const full = quotes.length ? `${d.text}\n\n${fu.source}: ${quotes.map((q) => `"${q}"`).join(" ")}` : d.text;
              const subject = fu.agentSubject(d.about.length === 1 ? run.cards.get(d.about[0])?.title ?? null : null);
              return (
                <li key={k} className="rounded-lg border border-line bg-raised p-3 motion-safe:animate-[fadein_.3s_ease-out_both]" style={{ animationDelay: `${200 + k * 70}ms` }} data-testid="agent-draft">
                  <p className="text-sm font-semibold text-muted">{a.to(d.to)}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[0.9375rem] text-ink">{d.text}</p>
                  {quotes.length ? <div className="mt-2 flex flex-col gap-1.5"><p className="text-xs font-semibold text-muted">{fu.source}</p>{quotes.map((q, n) => <Quote key={n}>{q}</Quote>)}</div> : null}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" icon={ClipboardCopy} aria-label={a.copyFor(d.to)} onClick={async () => { try { await navigator.clipboard.writeText(full); setCopied(k); setTimeout(() => setCopied(null), 2500); } catch { /* clipboard blocked */ } }}>{a.copy}</Button>
                    <a href={mailtoHref({ subject, text: full })} aria-label={fu.mailFor(d.to)} title={fu.mailNote} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2"><Mail size={16} aria-hidden />{fu.mail}</a>
                    <span role="status">{copied === k ? <Chip tone="ok" icon={Check} className="desk-pop">{a.copied}</Chip> : null}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {run.steps.length ? (
        <details className="group text-sm">
          <summary className="cursor-pointer font-semibold text-muted hover:text-ink">{a.stepsTitle} ({run.steps.length})</summary>
          <ol className="mt-1.5 flex flex-col gap-1 text-ink-body">
            {run.steps.map((s, k) => (
              <li key={k} className="flex items-baseline gap-2">
                <span className="inline-grid size-5 shrink-0 place-items-center rounded-[2px] bg-raised text-xs font-bold text-muted tabular-nums">{k + 1}</span>{a.step(s.tool, s.args, s.count)}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {run.dropped ? <p className="text-xs text-muted">{a.dropped(run.dropped)}</p> : null}
    </div>
  );
}
