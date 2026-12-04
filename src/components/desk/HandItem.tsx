"use client";

// Add an item by hand. Used when the reader is down, or when a person simply knows what the item is.
import { useState } from "react";
import { copy } from "@/ui/copy";
import type { HandInput } from "@/lib/extraction/hand";
import { btnQuiet, field } from "./ui";

const FUNCS = Object.keys(copy.functions) as (keyof typeof copy.functions)[];

export default function HandItem({ open, onToggle, onAdd, busy }: { open: boolean; onToggle: (o: boolean) => void; onAdd: (h: HandInput) => Promise<boolean>; busy: boolean }) {
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [fn, setFn] = useState<keyof typeof copy.functions>("OPS");
  return (
    <details open={open} onToggle={(e) => onToggle((e.target as HTMLDetailsElement).open)} className="mt-3 rounded-lg border border-line bg-surface p-3">
      <summary className="cursor-pointer text-sm font-medium text-ink">{copy.hand.title}</summary>
      <p className="mt-1 text-xs text-muted">{copy.hand.body}</p>
      <div className="mt-2 grid gap-2">
        <label className="grid gap-1 text-xs text-muted">{copy.desk.titleLabel}
          <input value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={field} />
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="grid gap-1 text-xs text-muted">{copy.desk.owner}
            <input value={owner} maxLength={80} placeholder={copy.desk.noOwner} onChange={(e) => setOwner(e.target.value)} className={field} />
          </label>
          <label className="grid gap-1 text-xs text-muted">{copy.desk.due}
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={field} />
          </label>
        </div>
        <label className="grid gap-1 text-xs text-muted">{copy.hand.area}
          <select value={fn} onChange={(e) => setFn(e.target.value as typeof fn)} className={field}>
            {FUNCS.map((k) => <option key={k} value={k}>{copy.functions[k]}</option>)}
          </select>
        </label>
        <div>
          <button className={btnQuiet} disabled={busy || !title.trim()} onClick={async () => {
            if (await onAdd({ title, ownerName: owner || null, dueDate: due || null, hrFunction: fn })) { setTitle(""); setOwner(""); setDue(""); }
          }}>{copy.hand.add}</button>
        </div>
      </div>
    </details>
  );
}
