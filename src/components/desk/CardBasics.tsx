"use client";

// Card drawer basics (R27, Mo Dec 6): which project a card is in, who owns it and when it is due, each changed in place.
// Project and owner: the card's creator or a desk owner (the server checks). Due date: anyone who can read the card (R21).
// Every change writes one event to the card's history and offers Undo. When the card has no owner, the desk suggests one
// from People titles and areas (lib/people/suggest); it is only a suggestion until a person presses Use.
import { useState } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, Field, fieldClass, selectClass } from "@/ui/kit";
import { suggestOwner } from "@/lib/people/suggest";
import { areaName } from "@/ui/kit";
import type { Item } from "@/lib/data/types";
import { copy } from "@/ui/copy";

const c = copy.projects.card;
const NEW = "__new__";

export function CardBasics({ item }: { item: Item }) {
  const desk = useDesk();
  const [newProject, setNewProject] = useState<string | null>(null);
  const [newOwner, setNewOwner] = useState<string | null>(null);
  const busy = desk.pending.has(`i:${item.id}`);
  const canEdit = item.createdBy === desk.actor.id || desk.role === "owner";
  const names = [...new Set(desk.projects.map((p) => p.name).filter((n): n is string => !!n))];
  if (item.project && !names.includes(item.project)) names.push(item.project);
  const people = [...new Set([...desk.profiles.map((p) => p.name), ...desk.members.map((m) => m.name)])].sort((a, b) => a.localeCompare(b));
  const ownerKnown = !item.ownerName || people.includes(item.ownerName);
  const hint = !item.ownerName && !item.sealed ? suggestOwner({ title: item.title, detail: item.detail, sourceQuote: item.sourceQuote, hrFunction: item.hrFunction }, desk.profiles) : null;

  return (
    <section aria-label={c.project} className="grid gap-3">
      <Field label={c.project} hint={canEdit ? undefined : c.whoCanChange}>
        {newProject === null ? (
          <select id="drawer-project" data-testid="drawer-project" value={item.project ?? ""} disabled={busy || !canEdit} className={selectClass}
            onChange={(e) => { const v = e.target.value; if (v === NEW) setNewProject(""); else void desk.setItemProject(item, v || null); }}>
            <option value="">{c.noProject}</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value={NEW}>{c.newProject}</option>
          </select>
        ) : (
          <span className="flex gap-2">
            <input aria-label={c.newProjectLabel} autoFocus value={newProject} maxLength={80} onChange={(e) => setNewProject(e.target.value)} className={fieldClass}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (newProject.trim()) void desk.setItemProject(item, newProject.trim()).then((ok) => { if (ok) setNewProject(null); }); } if (e.key === "Escape") { e.preventDefault(); setNewProject(null); } }} />
            <Button disabled={busy || !newProject.trim()} onClick={() => { void desk.setItemProject(item, newProject.trim()).then((ok) => { if (ok) setNewProject(null); }); }}>{c.add}</Button>
            <Button variant="ghost" onClick={() => setNewProject(null)}>{copy.projects.basics.cancel}</Button>
          </span>
        )}
      </Field>
      <Field label={c.owner} hint={canEdit ? undefined : c.whoCanChange}>
        {newOwner === null ? (
          <select id="drawer-owner" data-testid="drawer-owner" value={item.ownerName ?? ""} disabled={busy || !canEdit} className={selectClass}
            onChange={(e) => { const v = e.target.value; if (v === NEW) setNewOwner(""); else void desk.setOwner(item, v || null); }}>
            <option value="">{c.noOwner}</option>
            {!ownerKnown && item.ownerName ? <option value={item.ownerName}>{item.ownerName}</option> : null}
            {people.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value={NEW}>{c.someoneElse}</option>
          </select>
        ) : (
          <span className="flex gap-2">
            <input aria-label={c.ownerLabel} autoFocus value={newOwner} maxLength={80} onChange={(e) => setNewOwner(e.target.value)} className={fieldClass}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (newOwner.trim()) void desk.setOwner(item, newOwner.trim()).then((ok) => { if (ok) setNewOwner(null); }); } if (e.key === "Escape") { e.preventDefault(); setNewOwner(null); } }} />
            <Button disabled={busy || !newOwner.trim()} onClick={() => { void desk.setOwner(item, newOwner.trim()).then((ok) => { if (ok) setNewOwner(null); }); }}>{c.setOwner}</Button>
            <Button variant="ghost" onClick={() => setNewOwner(null)}>{copy.projects.basics.cancel}</Button>
          </span>
        )}
      </Field>
      {hint?.kind === "pick" && canEdit ? (
        <p className="-mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-ink" data-testid="drawer-suggest">
          <span className="min-w-0 flex-1">{c.suggest(hint.name, hint.because === "area" ? c.why.area(areaName(hint.area ?? "")) : c.why.title(hint.word ?? ""))}</span>
          <Button size="sm" disabled={busy} onClick={() => { void desk.setOwner(item, hint.name); }}>{c.use(hint.name)}</Button>
        </p>
      ) : null}
      <Field label={c.due}>
        <span className="flex gap-2">
          <input type="date" data-testid="drawer-due" value={item.dueDate ?? ""} disabled={busy} className={fieldClass}
            onChange={(e) => { if (e.target.value) void desk.setDue(item, e.target.value); }} />
          {item.dueDate ? <Button variant="ghost" disabled={busy} onClick={() => { void desk.setDue(item, null); }}>{c.clearDue}</Button> : null}
        </span>
      </Field>
    </section>
  );
}
