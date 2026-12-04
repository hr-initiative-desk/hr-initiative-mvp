"use client";

// One proposal waiting for a person. Blanks stay blank and are flagged; the person can fill them before approving.
import { useState } from "react";
import { copy } from "@/ui/copy";
import type { StoredProposal } from "@/lib/data/types";
import { btnPrimary, btnQuiet, chip, field } from "./ui";

export type Edits = { title?: string; ownerName?: string | null; dueDate?: string | null };

export default function ProposalCard({ p, busy, onApprove, onReject }: {
  p: StoredProposal; busy: boolean; onApprove: (edits?: Edits) => void; onReject: () => void;
}) {
  const d = p.data;
  const sealed = d.sensitivity.level === "sealed";
  const [title, setTitle] = useState(d.title);
  const [owner, setOwner] = useState(d.owner.name ?? "");
  const [due, setDue] = useState(d.due.date ?? "");
  const [editing, setEditing] = useState(false);

  const edits = (): Edits | undefined => {
    const e: Edits = {};
    if (title.trim() && title.trim() !== d.title) e.title = title.trim();
    if ((owner.trim() || null) !== d.owner.name) e.ownerName = owner.trim() || null;
    if ((due || null) !== d.due.date) e.dueDate = due || null;
    return Object.keys(e).length ? e : undefined;
  };
  const r = d.rasci;
  const roles: [string, string][] = [
    [copy.rasci.r, r.responsible ?? ""], [copy.rasci.a, r.approve ?? ""],
    [copy.rasci.s, r.support.join(", ")], [copy.rasci.c, r.consult.join(", ")], [copy.rasci.i, r.inform.join(", ")],
  ].filter(([, v]) => v) as [string, string][];
  const id = `p-${p.id}`;

  return (
    <li className={`rounded-xl border p-3 ${sealed ? "border-porphyry bg-porphyry-soft" : "border-line bg-surface"}`} data-testid="proposal">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`${chip} border-line bg-raised text-muted`}>{copy.functions[d.hr_function]}</span>
        {sealed ? <span className={`${chip} border-porphyry text-porphyry`}>{copy.desk.sealedBadge}</span> : null}
        {!d.owner.name && !owner ? <span className={`${chip} border-laurel bg-laurel-soft text-ink`}>{copy.desk.ownerBlank}</span> : null}
        {!d.due.date && !due ? <span className={`${chip} border-laurel bg-laurel-soft text-ink`}>{copy.desk.dueBlank}</span> : null}
      </div>
      {editing ? (
        <label className="mt-2 grid gap-1 text-xs text-muted">{copy.desk.titleLabel}
          <input value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
      ) : <h3 className="mt-2 text-sm font-semibold text-ink">{title}</h3>}
      {sealed ? <p className="mt-1 text-xs text-porphyry">{d.flags.includes("sealed_by_net") ? copy.desk.netReason : d.sensitivity.reason}</p> : null}
      {editing ? (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs text-muted" htmlFor={`${id}-owner`}>{copy.desk.owner}
            <input id={`${id}-owner`} value={owner} maxLength={80} placeholder={copy.desk.noOwner} onChange={(e) => setOwner(e.target.value)} className={field} />
          </label>
          <label className="grid gap-1 text-xs text-muted" htmlFor={`${id}-due`}>{copy.desk.due}
            <input id={`${id}-due`} type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
          </label>
          {!d.due.date && d.due.raw ? <p className="text-xs text-muted sm:col-span-2">{copy.desk.dueSaid(d.due.raw)}</p> : null}
        </div>
      ) : (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-muted">{copy.desk.owner}</dt><dd className="text-ink">{owner || copy.desk.noOwner}</dd>
          <dt className="text-muted">{copy.desk.due}</dt><dd className="text-ink">{due || d.due.raw || copy.desk.noDue}</dd>
        </dl>
      )}
      {roles.length ? (
        <div className="mt-2">
          <p className="text-xs text-muted">{r.basis === "stated" ? copy.rasci.stated : copy.rasci.suggested}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {roles.map(([k, v]) => <li key={k} className={`${chip} border-line bg-raised text-ink`}><span className="mr-1 font-semibold">{k}</span>{v}</li>)}
          </ul>
        </div>
      ) : null}
      <blockquote className="mt-2 rounded-lg border border-line bg-raised px-2.5 py-2 text-xs text-muted">
        <span className="sr-only">{copy.desk.quote}: </span>{d.source_quote}
      </blockquote>
      {d.flags.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={copy.desk.checks}>
          {d.flags.map((f) => <li key={f} className={`${chip} border-line bg-stone text-muted`}>{copy.flags[f]}</li>)}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={() => onApprove(edits())}>{copy.desk.approve}</button>
        <button className={btnQuiet} disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? copy.desk.doneEditing : copy.desk.edit}</button>
        <button className={btnQuiet} disabled={busy} onClick={onReject}>{copy.desk.reject}</button>
      </div>
    </li>
  );
}
