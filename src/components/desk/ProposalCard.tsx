"use client";

// One proposal waiting for a person's yes. Blanks stay blank and are flagged; the person can fill them before approving.
import { useState } from "react";
import { Check, Clock, Lock, Pencil, Sparkles, Unlock, User, X } from "lucide-react";
import { copy } from "@/ui/copy";
import type { StoredProposal } from "@/lib/data/types";
import { AreaSelect, Button, Chip, Field, FunctionChip, Quote, fieldClass } from "@/ui/kit";
import { shortDate } from "@/ui/format";
import type { Edits } from "./DeskProvider";
import { topicOnly } from "@/lib/sensitivity/topicOnly";
import { suggestOwner } from "@/lib/people/suggest";
import type { Profile } from "@/lib/people/profiles";
import { areaName } from "@/ui/kit";
import { profiles as pc } from "@/ui/copy/profiles";

export { topicOnly };

export type { Edits };

const TOPIC: Record<string, string> = { individual_employee: "One person", pay: "Pay", discipline: "Discipline", medical: "Medical", leave: "Leave", investigation: "Investigation", performance: "Performance" };

// On a phone the list becomes a stack: only the current proposal shows, and the stack bar on Intake steps through the rest.
const STACK = { none: "", hidden: "max-sm:hidden", current: "max-sm:!border-t-0 max-sm:!pt-1 max-sm:motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]" } as const;

export default function ProposalCard({ p, n, busy, onApprove, onReject, onApproveShared, areas = [], stack, profiles = [] }: {
  p: StoredProposal; n?: number; stack?: "current" | "hidden"; busy: boolean; onApprove: (edits?: Edits) => void; onReject: () => void; onApproveShared?: (edits?: Edits) => void; areas?: readonly string[];
  /** R19 people profiles: when the notes name no owner, the card suggests one from these (a person still has to use it and approve). */
  profiles?: readonly Profile[];
}) {
  const d = p.data;
  const sealed = d.sensitivity.level === "sealed";
  const [title, setTitle] = useState(d.title);
  const [owner, setOwner] = useState(d.owner.name ?? "");
  const [due, setDue] = useState(d.due.date ?? "");
  const [area, setArea] = useState(d.hr_function as string);
  const [editing, setEditing] = useState(false);
  const [used, setUsed] = useState(false);
  const hint = owner.trim() ? null : suggestOwner({ title: title.trim() || d.title, detail: d.detail, sourceQuote: d.source_quote, hrFunction: area, ownerName: owner }, profiles);
  const why = hint?.kind === "pick"
    ? hint.because === "area" ? pc.because.area(areaName(hint.area!)) : hint.because === "area_title" ? pc.because.area_title(areaName(hint.area!), hint.word!) : pc.because.title(hint.word!)
    : null;

  const edits = (): Edits | undefined => {
    const e: Edits = {};
    if (title.trim() && title.trim() !== d.title) e.title = title.trim();
    if ((owner.trim() || null) !== d.owner.name) e.ownerName = owner.trim() || null;
    if ((due || null) !== d.due.date) e.dueDate = due || null;
    if (area !== d.hr_function) e.hrFunction = area;
    return Object.keys(e).length ? e : undefined;
  };
  const r = d.rasci;
  const roles = ([
    [copy.rasci.r, r.responsible ?? ""], [copy.rasci.a, r.approve ?? ""],
    [copy.rasci.s, r.support.join(", ")], [copy.rasci.c, r.consult.join(", ")], [copy.rasci.i, r.inform.join(", ")],
  ] as [string, string][]).filter(([, v]) => v);
  const id = `p-${p.id}`;
  // Re-checked against the edited title and owner, so an edit that names someone takes the one-click share away.
  const shareable = topicOnly(d, { title: title.trim() || d.title, ownerName: owner.trim() || null }) && !!onApproveShared;
  const topics = d.sensitivity.categories.map((c) => TOPIC[c] ?? c).join(", ");

  return (
    <li data-testid="proposal" data-guide="proposal" data-proposal={p.id} data-land={p.id} data-land-name={d.title} className={`grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-1 ${sealed ? "my-2 rounded-xl border border-porphyry-line bg-porphyry-soft p-4" : "border-line py-4 [&+li]:border-t first:pt-1"} ${STACK[stack ?? "none"]}`}>
      <span aria-hidden className="font-display text-lg font-bold leading-snug text-laurel">{n ?? ""}</span>
      <div className="flex min-w-0 flex-col gap-2.5">
        {editing ? (
          <Field label={copy.desk.titleLabel}><input value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={fieldClass} /></Field>
        ) : <h3 className="text-[1.0625rem] font-bold leading-snug text-ink">{title}</h3>}
        <div className="flex flex-wrap gap-1.5">
          <FunctionChip fn={area} />
          {sealed ? <Chip tone="seal" icon={Lock}>{topics ? copy.desk.sealedTopics(topics) : copy.desk.sealedBadge}</Chip> : null}
          {owner ? <Chip icon={User}>{owner}</Chip> : <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip>}
          {due ? <Chip icon={Clock}>{copy.desk.dueOn(shortDate(due) ?? due)}</Chip> : <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip>}
        </div>
        {hint?.kind === "pick" ? (
          <div data-testid="owner-suggestion" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-ink-body motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]" title={pc.suggestRule}>
            <Sparkles size={15} aria-hidden className="shrink-0 text-laurel-ink" />
            <span>{pc.suggested}: <b className="text-ink">{hint.name}</b> <span className="text-muted">({why})</span></span>
            <Button size="sm" icon={User} disabled={busy} className="ml-auto" onClick={() => { setOwner(hint.name); setUsed(true); }}>{pc.use(hint.name)}</Button>
          </div>
        ) : hint?.kind === "tie" ? (
          <p className="flex items-center gap-2 text-sm text-muted" title={pc.suggestRule}><Sparkles size={15} aria-hidden className="shrink-0" />{pc.tie(hint.names)}</p>
        ) : null}
        {used && hint === null && owner ? <p className="text-sm text-muted">{pc.usedNote}</p> : null}
        {sealed ? <p className="text-sm text-porphyry">{d.flags.includes("review_meeting") ? copy.desk.reviewReason : d.flags.includes("sealed_by_net") ? copy.desk.netReason : d.sensitivity.reason}</p> : null}
        {shareable ? <p className="text-sm text-ink-body">{copy.desk.topicOnly}</p> : null}
        {editing ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label={copy.areas.label}><AreaSelect id={`${id}-area`} value={area} custom={areas} onChange={setArea} /></Field>
            <Field label={copy.desk.owner}><input id={`${id}-owner`} value={owner} maxLength={80} placeholder={copy.desk.noOwner} onChange={(e) => { setOwner(e.target.value); setUsed(false); }} className={fieldClass} /></Field>
            <Field label={copy.desk.due} hint={!d.due.date && d.due.raw ? copy.desk.dueSaid(d.due.raw) : undefined}><input id={`${id}-due`} type="date" value={due} onChange={(e) => setDue(e.target.value)} className={fieldClass} /></Field>
          </div>
        ) : null}
        <Quote>{d.source_quote}</Quote>
        {roles.length ? (
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-body" title={r.basis === "stated" ? copy.rasci.stated : copy.rasci.suggested}>
            <span className="sr-only">{r.basis === "stated" ? copy.rasci.stated : copy.rasci.suggested}: </span>
            {roles.map(([k, v]) => <span key={k}><b className="mr-1 text-ink">{k}</b>{v}</span>)}
            {r.basis !== "stated" ? <span className="text-muted">({copy.rasci.suggestedShort})</span> : null}
          </p>
        ) : null}
        {d.flags.filter((f) => f !== "sealed_by_net" && f !== "review_meeting").length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={copy.desk.checks}>
            {d.flags.filter((f) => f !== "sealed_by_net" && f !== "review_meeting").map((f) => <li key={f}><Chip>{copy.flags[f]}</Chip></li>)}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button data-guide="approve" variant="primary" icon={Check} disabled={busy} onClick={() => onApprove(edits())}>{copy.desk.approve}</Button>
          {shareable ? <Button icon={Unlock} disabled={busy} onClick={() => onApproveShared!(edits())}>{copy.desk.approveShared}</Button> : null}
          <Button icon={X} disabled={busy} onClick={onReject}>{copy.desk.reject}</Button>
          <Button icon={Pencil} disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? copy.desk.doneEditing : copy.desk.edit}</Button>
        </div>
      </div>
    </li>
  );
}
