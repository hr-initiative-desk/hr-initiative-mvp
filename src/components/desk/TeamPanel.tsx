"use client";

// The team on People: one card per person with an avatar chip, title, the areas they own and time with the team.
// Profiles (R19) are what the desk reads to suggest an owner; they describe a role, never how well anyone works.
// Everyone sees them; only desk owners edit (the server checks). The count is of open cards a person is named on, never a score.
import { mine as mineCopy } from "@/ui/copy/mine";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Pencil, Plus, UserRound, Users, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import Avatar from "@/components/desk/Avatar";
import { useNow } from "@/components/desk/useNow";
import { Button, Field, FunctionChip, Panel, areaName, fieldClass } from "@/ui/kit";
import { BUILT_IN_AREAS } from "@/lib/data/areas";
import { cleanProfile, profileFor, tenure, type Profile } from "@/lib/people/profiles";
import { buildWeb } from "@/lib/people/web";
import type { Item } from "@/lib/data/types";
import { profiles as c } from "@/ui/copy/profiles";
import TitleEdit from "@/components/desk/TitleEdit";
import { names as nc } from "@/ui/copy/names";

type Row = { name: string; profile: Profile | null; cards: number };

/** Profiles first, then anyone named on a readable open card who has no profile yet. */
export function teamRows(profiles: readonly Profile[], items: Item[]): Row[] {
  const web = buildWeb(items);
  const count = (n: string) => web.people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.cards ?? 0;
  const rows: Row[] = profiles.map((p) => ({ name: p.name, profile: p, cards: count(p.name) }));
  for (const p of web.people) if (!profileFor(profiles, p.name)) rows.push({ name: p.name, profile: null, cards: p.cards });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export function useAvatarImage() {
  const desk = useDesk();
  // A profile linked to an account matches by id only; the name is a fallback for people with no linked profile.
  return (name: string, p: Profile | null) =>
    desk.meImage && (p?.userId ? p.userId === desk.actor.id : !!desk.personName && desk.personName.toLowerCase() === name.toLowerCase()) ? desk.meImage : null;
}

export default function TeamPanel({ items }: { items: Item[] }) {
  const desk = useDesk();
  const now = useNow();
  const today = now ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}` : null;
  const rows = teamRows(desk.profiles, items);
  const owner = desk.role === "owner";
  const imageOf = useAvatarImage();
  const [editing, setEditingRaw] = useState<Profile | "new" | null>(null);
  // Focus goes back to the button that opened the editor.
  const opener = useRef<HTMLElement | null>(null);
  const setEditing = (v: Profile | "new" | null) => {
    if (v) opener.current = document.activeElement as HTMLElement | null;
    setEditingRaw(v);
    if (!v) queueMicrotask(() => opener.current?.focus());
  };

  return (
    <Panel title={c.team} icon={Users} id="team" meta={owner ? <Button size="sm" icon={Plus} onClick={() => setEditing("new")}>{c.add}</Button> : undefined}>
      <p className="mb-4 text-sm text-muted">{c.teamNote}{owner ? "" : ` ${c.memberNote}`}</p>
      {owner && desk.profiles.length === 0 && rows.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-stone px-3 py-2.5 text-sm text-ink-body">
          <span>{c.noProfilesYet}</span>
          <Button size="sm" disabled={desk.demoBusy} onClick={() => desk.loadDemo()}>{c.fillDemo}</Button>
        </div>
      ) : null}
      {rows.length === 0 ? <DeskEmpty>{c.teamEmpty}</DeskEmpty> : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3" data-testid="team">
          {rows.map(({ name, profile: p, cards }, k) => {
            const t = p && today ? tenure(p.startDate, today) : null;
            return (
              <li key={name} style={{ animationDelay: `${Math.min(k, 8) * 40}ms` }} className="flex min-w-0 gap-3 rounded-xl border border-line bg-surface p-3.5 motion-safe:animate-[land_.32s_cubic-bezier(.2,.8,.2,1)_both]">
                <Avatar name={name} image={imageOf(name, p)} size={44} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold leading-snug text-ink">{name}{p?.lead ? <span data-chip className="ml-2 rounded-[2px] border border-laurel bg-laurel-soft px-1.5 py-0.5 align-middle text-xs font-bold text-laurel-ink">{c.leadChip}</span> : null}</p>
                      {p || owner ? <TitleEdit name={name} title={p?.title ?? null} /> : <p className="truncate text-sm text-muted">{c.noProfile}</p>}
                    </div>
                    {owner ? (
                      <Button variant="icon" size="sm" icon={p ? Pencil : Plus} aria-label={c.edit(name)} title={c.edit(name)}
                        onClick={() => setEditing(p ?? { name, title: null, areas: [], startDate: null })} />
                    ) : null}
                  </div>
                  {p?.areas.length ? (
                    <ul className="flex flex-wrap gap-1" aria-label={`${c.owns}: ${p.areas.map(areaName).join(", ")}`}>
                      {p.areas.map((a) => <li key={a}><FunctionChip fn={a} /></li>)}
                    </ul>
                  ) : p ? <p className="text-xs text-muted">{c.noAreas}</p> : null}
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
                    {t ? <span className="inline-flex items-center gap-1" title={p?.startDate ? c.since(p.startDate) : undefined}><CalendarDays size={12} aria-hidden />{c.tenure(t.years, t.months)}</span> : null}
                    <span className="tabular-nums">{c.cards(cards)}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing ? <ProfileDialog start={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </Panel>
  );
}

function ProfileDialog({ start, onClose }: { start: Profile | null; onClose: () => void }) {
  const desk = useDesk();
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(start?.name ?? "");
  const [title, setTitle] = useState(start?.title ?? "");
  const [areas, setAreas] = useState<string[]>(start?.areas ?? []);
  const [date, setDate] = useState(start?.startDate ?? "");
  const [lead, setLead] = useState(start?.lead === true);
  const [linkTo, setLinkTo] = useState(start?.userId ?? "");
  const [bad, setBad] = useState(false);
  const busy = desk.pending.has("profiles");
  const fixedName = !!start;

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const toggle = (a: string) => setAreas((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]));
  const save = async () => {
    // The link is sent only when the owner changed it (null unlinks); left out, the server keeps whatever link is stored now.
    const base = cleanProfile({ ...start, name, title: title || null, areas, startDate: date || null, userId: null, lead });
    const changed = linkTo !== (start?.userId ?? "");
    const p = base ? (changed ? { ...base, userId: linkTo || null } : { name: base.name, title: base.title, areas: base.areas, startDate: base.startDate, ...(base.lead ? { lead: true } : {}) }) : null;
    if (!p) { setBad(true); return; }
    if (await desk.saveProfile(p)) onClose();
  };
  const all = [...BUILT_IN_AREAS, ...desk.areas];

  return (
    <dialog ref={ref} aria-labelledby="profile-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-auto w-[min(520px,calc(100vw-24px))] rounded-xl border border-line bg-raised p-0 text-ink shadow-2 backdrop:bg-[rgb(22_24_28/0.35)]">
      <form method="dialog" className="flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="flex items-center gap-3">
          {name.trim() ? <Avatar name={name} size={40} /> : <span className="grid size-10 place-items-center rounded-full border border-line bg-stone text-muted"><UserRound size={18} aria-hidden /></span>}
          <h2 id="profile-title" className="flex-1 text-xl font-bold">{start ? `${c.editTitle}: ${start.name}` : c.addTitle}</h2>
          <Button variant="icon" size="sm" icon={X} aria-label={c.close} onClick={onClose} />
        </div>
        <Field label={c.name} hint={bad ? <span className="text-danger">{c.badName}</span> : undefined}>
          <input value={name} readOnly={fixedName} maxLength={80} onChange={(e) => { setName(e.target.value); setBad(false); }} className={`${fieldClass} read-only:bg-stone`} autoFocus={!fixedName} />
        </Field>
        <Field label={c.title} hint={nc.titleHint}><input value={title} maxLength={80} placeholder={c.titlePlaceholder} onChange={(e) => setTitle(e.target.value)} className={fieldClass} autoFocus={fixedName} /></Field>
        <fieldset className="grid gap-1.5">
          <legend className="text-sm font-medium text-muted">{c.areas}</legend>
          <p className="text-xs text-muted">{c.areasHint}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {all.map((a) => {
              const on = areas.includes(a);
              return (
                <button key={a} type="button" aria-pressed={on} onClick={() => toggle(a)}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[2px] border px-2.5 text-[0.8125rem] font-semibold transition-colors ${on ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-line-strong bg-raised text-ink-body hover:border-muted hover:bg-stone active:bg-stone-2"}`}>
                  {areaName(a)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="flex items-start gap-2 text-sm text-ink-body">
          <input type="checkbox" data-testid="profile-lead" checked={lead} onChange={(e) => setLead(e.target.checked)} className="mt-0.5 size-4 cursor-pointer accent-laurel" />
          <span><b className="text-ink">{c.lead}</b><span className="block text-xs text-muted">{c.leadHint}</span></span>
        </label>
        <Field label={c.start} hint={c.startHint}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
        {desk.live ? (
          <Field label={mineCopy.linked} hint={mineCopy.linkedHint}>
            <select data-testid="profile-link" value={linkTo} onChange={(e) => setLinkTo(e.target.value)} className={fieldClass}>
              <option value="">{mineCopy.linkedNone}</option>
              {desk.members.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
              {linkTo && !desk.members.some((x) => x.userId === linkTo) ? <option value={linkTo}>{mineCopy.formerMember}</option> : null}
            </select>
          </Field>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{c.cancel}</Button>
          <Button type="submit" variant="primary" disabled={busy}>{c.save}</Button>
        </div>
      </form>
    </dialog>
  );
}
