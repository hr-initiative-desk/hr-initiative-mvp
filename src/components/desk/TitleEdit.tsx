"use client";
// R25: a person's title, edited in place by a desk owner (People cards and Settings team rows). Saving shows an Undo toast that
// puts back the old title. The hint says what a title is for: it feeds owner suggestions, and stays a suggestion.
import { useEffect, useId, useRef, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, fieldClass } from "@/ui/kit";
import { MAX_TITLE } from "@/lib/people/profiles";
import { names as c } from "@/ui/copy/names";

export default function TitleEdit({ name, userId, title, className }: { name: string; userId?: string | null; title: string | null; className?: string }) {
  const desk = useDesk();
  const owner = desk.role === "owner";
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(title ?? "");
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const hint = useId();
  const busy = desk.pending.has("profiles");
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const close = () => { setOpen(false); queueMicrotask(() => opener.current?.focus()); };
  const save = async () => { if (await desk.setTitle({ name, userId }, v.trim() || null)) close(); };

  if (!open) {
    return (
      <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 ${className ?? ""}`} data-title-of={name}>
        <span className={`truncate text-sm ${title ? "text-ink-body" : "text-muted"}`}>{title ?? c.titleNone}</span>
        {owner ? (
          <button ref={opener} type="button" onClick={() => { setV(title ?? ""); setOpen(true); }} aria-label={title ? c.editTitle(name) : c.setTitle(name)} title={title ? c.editTitle(name) : c.setTitle(name)}
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-transparent text-muted transition-colors duration-150 hover:border-line hover:bg-stone hover:text-ink active:bg-stone-2">
            <Pencil size={13} aria-hidden />
          </button>
        ) : null}
      </span>
    );
  }
  return (
    <form className={`grid w-full gap-1.5 ${className ?? ""}`} data-title-edit={name}
      onSubmit={(e) => { e.preventDefault(); void save(); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <label className="sr-only" htmlFor={`${hint}-in`}>{c.title}: {name}</label>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <input id={`${hint}-in`} ref={input} value={v} maxLength={MAX_TITLE} placeholder={c.titlePlaceholder} aria-describedby={hint}
          onChange={(e) => setV(e.target.value)} className={`${fieldClass} min-h-9 min-w-[10rem] flex-1 basis-[12rem] text-sm`} />
        <div className="flex items-center gap-1.5">
          <Button type="submit" size="sm" variant="primary" icon={Check} disabled={busy}>{c.titleSave}</Button>
          <Button size="sm" variant="ghost" icon={X} onClick={close} aria-label={c.titleCancel} title={c.titleCancel} />
        </div>
      </div>
      <p id={hint} className="text-xs text-muted">{c.titleHint}</p>
    </form>
  );
}
