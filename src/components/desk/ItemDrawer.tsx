"use client";

// The card drawer from the Version 3 mockup: one card in full, with the words from the notes it came from,
// who is named on it, and its history. A native <dialog> gives focus trapping, Escape and an inert page for free.
// It only ever opens a card that is in the viewer's readable list, so a sealed card never opens for someone who cannot read it.
import { useEffect, useRef } from "react";
import { Clock, Link2, Lock, User, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import ItemHistory from "@/components/desk/ItemHistory";
import { DrawerFollowup } from "@/components/desk/FollowupsPanel";
import { DrawerDocuments } from "@/components/desk/Documents";
import { DrawerDeadline } from "@/components/desk/Deadlines";
import { CardBasics } from "@/components/desk/CardBasics";
import { DrawerReminders } from "@/components/desk/Reminders";
import { useNow } from "@/components/desk/useNow";
import { ProjectDot, projectLabel } from "@/components/desk/Projects";
import { AreaSelect, Button, Chip, Field, Quote } from "@/ui/kit";
import { projectOf } from "@/lib/projects/summary";
import { ROLE_ORDER } from "@/lib/people/web";
import { shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";
import { blockerOf, linkChoices, waitingOn } from "@/lib/waits/waits";

const laneName = (s: string) => (s === "in_progress" ? copy.lanes.inProgress : s === "done" ? copy.lanes.done : copy.lanes.open);

export default function ItemDrawer() {
  const desk = useDesk();
  const ref = useRef<HTMLDialogElement>(null);
  const now = useNow();
  const item = desk.openId ? desk.items.find((i) => i.id === desk.openId) : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (item && !d.open) d.showModal();
    if (!item && d.open) d.close();
  }, [item]);

  const proj = item ? desk.projects.find((p) => p.key === projectOf(item)) : undefined;
  const r = item?.roles;
  const named = r ? ROLE_ORDER.map((k) => {
    const names = k === "responsible" ? [r.responsible] : k === "approve" ? [r.approve] : r[k];
    const list = names.filter((n): n is string => !!n);
    return list.length ? { k, list } : null;
  }).filter((x): x is { k: (typeof ROLE_ORDER)[number]; list: string[] } => !!x) : [];

  const blocker = item ? blockerOf(item, desk.items) : null;
  // The current blocker stays pickable even when it is done, so the select always shows the truth.
  const choices = item ? [...(blocker && blocker.status === "done" ? [blocker] : []), ...linkChoices(item, desk.items)] : [];
  const frees = item ? waitingOn(item, desk.items) : [];
  const busy = item ? desk.pending.has(`i:${item.id}`) : false;

  return (
    <dialog
      ref={ref}
      aria-labelledby="drawer-title"
      onClose={() => desk.openItem(null)}
      onClick={(e) => { if (e.target === ref.current) desk.openItem(null); }}
      className="drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(440px,100vw)] max-w-none overflow-y-auto border-l border-line bg-raised p-0 text-ink shadow-2 backdrop:bg-[rgb(22_24_28/0.35)]"
    >
      {item ? (
        <div className="flex min-h-full flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id="drawer-title" className="text-xl font-bold leading-snug">{item.sealed ? <Lock size={18} aria-hidden className="mr-1.5 inline align-[-2px] text-porphyry" /> : null}{item.title}</h2>
            <Button variant="icon" size="sm" icon={X} aria-label={copy.drawer.close} onClick={() => desk.openItem(null)} />
          </div>
          {proj ? <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted"><ProjectDot p={proj} />{projectLabel(proj)}</p> : null}
          <div className="flex flex-wrap gap-1.5">
            <Chip tone={item.sealed ? "seal" : "neutral"}>{laneName(item.status)}</Chip>
            {item.ownerName ? <Chip icon={User}>{item.ownerName}</Chip> : <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip>}
            {item.dueDate ? <Chip icon={Clock}>{copy.desk.dueOn(shortDate(item.dueDate)!)}</Chip> : <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip>}
          </div>
          {!item.sealed && item.status !== "done" ? <DrawerDeadline key={item.id} item={item} /> : null}
          <CardBasics key={`basics:${item.id}`} item={item} />
          <DrawerReminders key={`remind:${item.id}`} item={item} />
          <Field label={copy.areas.label} hint={item.createdBy === desk.actor.id || desk.role === "owner" ? undefined : copy.areas.whoCanChange}>
            <AreaSelect id="drawer-area" value={item.hrFunction} custom={desk.areas} disabled={desk.pending.has(`i:${item.id}`) || (item.createdBy !== desk.actor.id && desk.role !== "owner")} onChange={(v) => { void desk.setArea(item, v); }} />
          </Field>
          {item.sealed ? <p className="rounded-lg border border-porphyry-line bg-porphyry-soft px-3 py-2 text-sm text-ink">{copy.drawer.sealedNote}</p> : null}
          {item.detail ? <p className="text-[0.9375rem] text-ink-body">{item.detail}</p> : null}
          <section aria-labelledby="drawer-source">
            <h3 id="drawer-source" className="mb-1.5 text-sm font-semibold text-muted">{copy.drawer.source}</h3>
            <Quote>{item.sourceQuote}</Quote>
            <p className="mt-1.5 text-xs text-muted">{copy.drawer.sourceNote}</p>
          </section>
          {!item.sealed ? <DrawerFollowup item={item} now={now} /> : null}
          {!item.sealed ? <DrawerDocuments item={item} /> : null}
          {named.length ? (
            <section aria-labelledby="drawer-roles">
              <h3 id="drawer-roles" className="mb-1.5 text-sm font-semibold text-muted">{copy.drawer.roles}</h3>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[0.9375rem]">
                {named.map(({ k, list }) => (
                  <div key={k} className="contents"><dt className="text-muted">{copy.people.webRoles[k]}</dt><dd className="text-ink">{list.join(", ")}</dd></div>
                ))}
              </dl>
            </section>
          ) : null}
          <section aria-labelledby="drawer-waits">
            <h3 id="drawer-waits" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-muted"><Link2 size={16} aria-hidden />{copy.waits.label}</h3>
            {choices.length || blocker ? (
              <>
                <label className="sr-only" htmlFor="drawer-waits-pick">{copy.waits.label}</label>
                <select
                  id="drawer-waits-pick"
                  value={blocker?.id ?? ""}
                  aria-busy={busy}
                  onChange={(e) => { if (!busy) void desk.link(item, e.target.value || null); }}
                  className="min-h-10 w-full cursor-pointer rounded-lg border border-line-strong bg-raised px-2.5 text-[0.9375rem] text-ink transition-colors hover:border-muted aria-busy:opacity-60"
                >
                  <option value="">{copy.waits.pick}</option>
                  {choices.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
                {blocker ? <p className="mt-1.5 text-sm text-muted">{copy.waits.status(laneName(blocker.status))}</p> : <p className="mt-1.5 text-xs text-muted">{copy.waits.note}</p>}
              </>
            ) : <p className="text-sm text-muted">{copy.waits.none}</p>}
            {frees.length ? <p className="mt-1.5 text-sm text-ink">{copy.waits.unblocks(frees.length)}</p> : null}
          </section>
          <section aria-labelledby="drawer-history">
            <h3 id="drawer-history" className="text-sm font-semibold text-muted">{copy.drawer.history}</h3>
            <ItemHistory events={desk.history[item.id] ?? []} nameOf={desk.nameOf} />
          </section>
        </div>
      ) : null}
    </dialog>
  );
}
