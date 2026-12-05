"use client";

// Add an item by hand. Used when the reader is down, or when a person simply knows what the item is.
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { copy } from "@/ui/copy";
import type { HandInput } from "@/lib/extraction/hand";
import { Button, Field, fieldClass, selectClass } from "@/ui/kit";

const FUNCS = Object.keys(copy.functions) as (keyof typeof copy.functions)[];

export default function HandItem({ open, onToggle, onAdd, busy }: { open: boolean; onToggle: (o: boolean) => void; onAdd: (h: HandInput) => Promise<boolean>; busy: boolean }) {
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [fn, setFn] = useState<keyof typeof copy.functions>("OPS");
  return (
    <details open={open} onToggle={(e) => onToggle((e.target as HTMLDetailsElement).open)} className="group mt-3 border-t border-line pt-1">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-2.5 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight size={16} aria-hidden className="transition-transform group-open:rotate-90" />{copy.hand.title}
      </summary>
      <p className="text-sm text-muted">{copy.hand.body}</p>
      <div className="mt-3 grid gap-3">
        <Field label={copy.desk.titleLabel}><input value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={fieldClass} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={copy.desk.owner}><input value={owner} maxLength={80} placeholder={copy.desk.noOwner} onChange={(e) => setOwner(e.target.value)} className={fieldClass} /></Field>
          <Field label={copy.desk.due}><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={fieldClass} /></Field>
        </div>
        <Field label={copy.hand.area}>
          <select value={fn} onChange={(e) => setFn(e.target.value as typeof fn)} className={selectClass}>
            {FUNCS.map((k) => <option key={k} value={k}>{copy.functions[k]}</option>)}
          </select>
        </Field>
        <div>
          <Button icon={Plus} disabled={busy || !title.trim()} onClick={async () => {
            if (await onAdd({ title, ownerName: owner || null, dueDate: due || null, hrFunction: fn })) { setTitle(""); setOwner(""); setDue(""); }
          }}>{copy.hand.add}</Button>
        </div>
      </div>
    </details>
  );
}
