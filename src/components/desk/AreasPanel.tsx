"use client";

// Settings: the desk's areas. Nine built in (what the reader picks from) plus up to 20 of the desk's own.
import { useState } from "react";
import { Plus, Tags, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { cleanArea, MAX_CUSTOM_AREAS } from "@/lib/data/areas";
import { Button, Field, FunctionChip, Panel, fieldClass } from "@/ui/kit";
import { copy } from "@/ui/copy";

const c = copy.areas;
const BUILT_IN = Object.keys(copy.functions);

export default function AreasPanel() {
  const desk = useDesk();
  const [name, setName] = useState("");
  const [bad, setBad] = useState(false);
  const busy = desk.pending.has("areas");
  const full = desk.areas.length >= MAX_CUSTOM_AREAS;
  const owner = desk.role === "owner";
  const add = async () => {
    const clean = cleanArea(name);
    if (!clean || desk.areas.some((a) => a.toLowerCase() === clean.toLowerCase())) { setBad(true); return; }
    if (await desk.setAreas([...desk.areas, clean])) { setName(""); setBad(false); }
  };
  return (
    <Panel title={c.title} icon={Tags} id="areas">
      <p className="max-w-[66ch] text-ink-body">{c.subtitle}</p>
      <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{c.builtIn}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">{BUILT_IN.map((f) => <li key={f}><FunctionChip fn={f} /></li>)}</ul>
      <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">{c.custom}</h3>
      {desk.areas.length ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {desk.areas.map((a) => (
            <li key={a} className="inline-flex items-center gap-1 rounded-[2px] bg-stone pl-2.5 text-[0.8125rem] font-semibold leading-[22px] text-ink-body">
              {a}
              {owner ? <button type="button" aria-label={c.remove(a)} disabled={busy} onClick={() => { void desk.setAreas(desk.areas.filter((x) => x !== a)); }} className="grid size-[22px] cursor-pointer place-items-center rounded-[2px] hover:bg-line focus-visible:outline-2 disabled:opacity-45"><X size={12} aria-hidden /></button> : <span className="w-2" />}
            </li>
          ))}
        </ul>
      ) : <p className="mt-1.5 text-sm text-muted">{c.empty}</p>}
      {!owner ? <p className="mt-3 text-sm text-muted">{c.ownersOnly}</p> : null}
      {owner ? <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Field label={c.addLabel} hint={bad ? c.bad : full ? c.max(MAX_CUSTOM_AREAS) : undefined}>
          <input value={name} maxLength={40} placeholder={c.placeholder} disabled={full} aria-invalid={bad || undefined} onChange={(e) => { setName(e.target.value); setBad(false); }} className={fieldClass} />
        </Field>
        <Button type="submit" icon={Plus} disabled={busy || full || !name.trim()}>{c.add}</Button>
      </form> : null}
      <p className="mt-2 text-sm text-muted">{c.note}</p>
    </Panel>
  );
}
