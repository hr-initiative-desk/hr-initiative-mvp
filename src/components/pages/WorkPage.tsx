"use client";

// Work: the board (Open, In progress, Done, Sealed) and the history ledger with undo.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import PressureMap from "@/components/desk/PressureMap";
import { ArrowLeft, ArrowRight, Columns3, GripVertical, Gauge, LayoutGrid, History, ListOrdered, Lock, LockOpen, Share2, Undo2, User, Clock, Link2 } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { eventText } from "@/components/desk/ItemHistory";
import { ProjectDot, ProjectPicker, projectLabel } from "@/components/desk/Projects";
import { inProject, projectOf } from "@/lib/projects/summary";
import { applyFilter, BRIEF_FILTERS, type BriefFilter } from "@/lib/brief/filter";
import { people, topThree } from "@/lib/ask/answer";
import { useNow } from "@/components/desk/useNow";
import { Button, Chip, CountUp, FunctionChip, PageHeader, Panel } from "@/ui/kit";
import { clock, shortDate } from "@/ui/format";
import type { Item, ItemEvent, ItemStatus } from "@/lib/data/types";
import { copy } from "@/ui/copy";
import { openBlocker, shortTitle } from "@/lib/waits/waits";
import { cardOrder, cardState, type CardState } from "@/lib/cards/order";
import { cards as cardsCopy } from "@/ui/copy/cards";
import { createMoveGuard } from "@/lib/cards/moveGuard";
import { drag as dragCopy } from "@/ui/copy/drag";

const ORDER: ItemStatus[] = ["open", "in_progress", "done"];
const laneName = (s: ItemStatus) => (s === "in_progress" ? copy.lanes.inProgress : s === "done" ? copy.lanes.done : copy.lanes.open);
// Shared by every card, so a double click on an arrow moves one card, not that card and then the one sliding in under it.
const moveGuard = createMoveGuard();

/** Drag and drop on the board. The same desk.move as the arrows, with the same expected-status check on the server.
 * Sealed cards never get a handle and the sealed lane never takes a drop, so a drag can not move work in or out of it. */
type DnD = {
  dragging: string | null;
  /** Keyboard pick-up: the card id and the column it is over now. */
  held: { id: string; lane: ItemStatus } | null;
  start(i: Item, e: DragEvent): void;
  end(): void;
  key(i: Item, e: KeyboardEvent): void;
  blur(i: Item): void;
};

function ItemCard({ i, dnd }: { i: Item; dnd?: DnD }) {
  const desk = useDesk();
  const [shareTo, setShareTo] = useState("");
  const k = ORDER.indexOf(i.status);
  const back = k > 0 ? ORDER[k - 1] : null;
  const on = k < ORDER.length - 1 ? ORDER[k + 1] : null;
  const mine = i.createdBy === desk.actor.id;
  const busy = desk.pending.has(`i:${i.id}`);
  const shared = desk.live ? desk.invited.has(i.id) : desk.sharedLocal.includes(i.id);
  const proj = desk.project === null ? desk.projects.find((p) => p.key === projectOf(i)) : undefined;
  const blocker = openBlocker(i, desk.items);
  const canDrag = !!dnd && !i.sealed && !busy;
  const others = desk.live ? desk.members.filter((m) => m.userId !== desk.actor.id) : [{ userId: desk.other.id, name: desk.other.name }];
  return (
    <li data-testid="item" data-guide="card" data-item={i.id} data-land={i.id} data-land-name={i.title} data-dragging={dnd?.dragging === i.id || dnd?.held?.id === i.id ? "" : undefined}
      draggable={canDrag || undefined} onDragStart={canDrag ? (e) => dnd!.start(i, e) : undefined} onDragEnd={canDrag ? dnd!.end : undefined}
      className={`rounded-xl border bg-raised p-3.5 shadow-1 ${i.sealed ? "border-porphyry-line" : "border-line"} ${canDrag ? "cursor-grab active:cursor-grabbing" : ""} ${dnd?.dragging === i.id ? "opacity-50" : ""} ${dnd?.held?.id === i.id ? "ring-2 ring-laurel ring-offset-2 ring-offset-stone" : ""}`}>
      <p className="flex items-start gap-1.5 font-semibold leading-snug text-ink">
        {canDrag ? (
          <button type="button" data-grab={i.id} aria-label={dragCopy.handle(i.title)} title={dragCopy.handleShort} aria-pressed={dnd!.held?.id === i.id}
            onKeyDown={(e) => dnd!.key(i, e)} onBlur={() => dnd!.blur(i)} disabled={busy}
            className="-ml-1.5 mt-[-2px] inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted transition-colors hover:bg-stone hover:text-ink active:bg-stone-2 aria-pressed:bg-laurel-soft aria-pressed:text-laurel-ink disabled:opacity-45">
            <GripVertical size={16} aria-hidden />
          </button>
        ) : null}
        <button data-guide={i.sealed ? undefined : "card-open"} onClick={() => desk.openItem(i.id)} title={copy.drawer.open(i.title)} className="cursor-pointer text-left underline-offset-2 hover:underline hover:text-laurel-ink">{i.title}</button>
      </p>
      {proj ? <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><ProjectDot p={proj} />{projectLabel(proj)}</p> : null}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <FunctionChip fn={i.hrFunction} />
        {i.sealed ? <Chip tone="seal" icon={Lock}>{laneName(i.status)}</Chip> : null}
        {shared ? <Chip>{copy.desk.sharedChip}</Chip> : null}
        {blocker ? <Chip tone="warn" icon={Link2}><span aria-hidden title={blocker.title}>{copy.waits.chip(shortTitle(blocker.title))}</span><span className="sr-only">{copy.waits.chip(blocker.title)}</span></Chip> : null}
      </div>
      <div className="mt-3 flex items-center gap-2">
        {back ? <Button variant="icon" size="sm" icon={ArrowLeft} aria-label={copy.desk.moveBack(laneName(back))} title={copy.desk.moveBack(laneName(back))} disabled={busy} onClick={() => { if (moveGuard.allow(Date.now())) void desk.move(i, back); }} /> : null}
        <p className="min-w-0 flex-1 truncate text-center text-sm text-muted">
          {i.ownerName ?? copy.desk.noOwner}{i.dueDate ? `, ${shortDate(i.dueDate)}` : ""}
        </p>
        {on ? <Button data-guide="move-on" variant="icon" size="sm" icon={ArrowRight} aria-label={copy.desk.moveOn(laneName(on))} title={copy.desk.moveOn(laneName(on))} disabled={busy} onClick={() => { if (moveGuard.allow(Date.now())) void desk.move(i, on); }} /> : null}
      </div>
      {mine ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
          <Button data-guide={i.sealed ? undefined : "seal"} size="sm" variant="ghost" icon={i.sealed ? LockOpen : Lock} disabled={busy} onClick={() => desk.toggleSeal(i)}>{i.sealed ? copy.desk.unseal : copy.desk.seal}</Button>
          {i.sealed && !shared && others.length ? (
            desk.live ? (
              <span className="inline-flex items-center gap-1">
                <label className="sr-only" htmlFor={`share-${i.id}`}>{copy.desk.shareWith}</label>
                <select id={`share-${i.id}`} value={shareTo} onChange={(e) => setShareTo(e.target.value)} className="min-h-9 cursor-pointer rounded-lg border border-line-strong bg-raised px-2 text-sm text-ink transition-colors hover:border-muted">
                  <option value="">{copy.desk.shareWith}</option>
                  {others.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                </select>
                <Button size="sm" icon={Share2} disabled={!shareTo} onClick={() => desk.share(i, shareTo)}>{copy.desk.share}</Button>
              </span>
            ) : <Button size="sm" variant="ghost" icon={Share2} onClick={() => desk.share(i, desk.other.id)}>{copy.desk.invite(desk.other.name.split(" ")[0])}</Button>
          ) : null}
          {i.sealed && desk.live && !others.length ? <span className="text-xs text-muted">{copy.desk.noTeammates}</span> : null}
        </div>
      ) : null}
      {!i.ownerName || !i.dueDate ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {!i.ownerName ? <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip> : null}
          {!i.dueDate ? <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip> : null}
        </div>
      ) : null}
    </li>
  );
}

function TopThree({ items }: { items: Item[] }) {
  const now = useNow();
  const top = now ? topThree(items, now) : [];
  return (
    <Panel title={copy.top.title} icon={ListOrdered} className="mb-5" id="top-three">
      <p className="-mt-1 mb-3 text-sm text-muted">{copy.top.note}</p>
      {!now ? null : top.length === 0 ? <DeskEmpty>{copy.top.empty}</DeskEmpty> : (
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3 md:divide-x md:divide-line">
          {top.map((i, k) => (
            <li key={i.id} className="min-w-0 md:px-4 md:first:pl-0">
              <span aria-hidden className="font-display text-2xl font-bold text-laurel">{copy.top.numerals[k]}</span>
              <p className="mt-1 font-semibold leading-snug text-ink">{i.title}</p>
              <p className="mt-1 text-sm text-muted">{copy.desk.dueOn(shortDate(i.dueDate)!)}, {copy.top.people(people(i))}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

type WorkView = "board" | "cards" | "map";
const VIEW_LABEL: Record<WorkView, string> = { board: copy.pressure.views.board, cards: cardsCopy.view, map: copy.pressure.views.map };

/** Cards: one calm grid in groups, what needs you first. The same cards and actions as the board, fewer columns to scan. */
function CardGrid({ items }: { items: Item[] }) {
  const desk = useDesk();
  const now = useNow();
  if (!now) return null;
  if (!items.length) return <DeskEmpty>{cardsCopy.empty}</DeskEmpty>;
  const groups = new Map<CardState, Item[]>();
  // Sealed work keeps its own lane here too, set apart in porphyry, never mixed into the open groups.
  const sealed = cardOrder(items.filter((i) => i.sealed), now);
  for (const i of cardOrder(items.filter((i) => !i.sealed), now)) {
    const k = cardState(i, now);
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return (
    <section aria-label={cardsCopy.label} className="flex min-w-0 flex-col gap-6">
      {[...groups].map(([k, list]) => (
        <div key={k}>
          <h2 className="mb-2.5 flex items-baseline gap-2 font-bold text-ink">
            {cardsCopy.groups[k]}
            <span className="text-sm font-medium text-muted tabular-nums">{cardsCopy.count(list.length)}</span>
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">{list.map((i) => <ItemCard key={i.id} i={i} />)}</ul>
        </div>
      ))}
      {sealed.length ? (
        <div className="rounded-xl border border-porphyry-line bg-porphyry-soft p-3.5">
          <h2 className="flex items-baseline gap-2 font-bold text-porphyry">
            <Lock size={16} aria-hidden className="self-center" />{copy.lanes.sealed}
            <span className="text-sm font-medium text-muted tabular-nums">{cardsCopy.count(sealed.length)}</span>
          </h2>
          <p className="mb-3 mt-1 text-xs text-muted">{desk.viewerIsColleague ? copy.desk.sealedHiddenNote : copy.lanes.sealedNote}</p>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">{sealed.map((i) => <ItemCard key={i.id} i={i} />)}</ul>
        </div>
      ) : null}
    </section>
  );
}

function ViewToggle({ view, onView }: { view: WorkView; onView: (v: WorkView) => void }) {
  const opts = [{ v: "board" as const, icon: Columns3 }, { v: "cards" as const, icon: LayoutGrid }, { v: "map" as const, icon: Gauge }];
  return (
    <div role="group" aria-label={copy.pressure.viewLabel} data-tour="views" className="mb-4 inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-line bg-raised p-1">
      {opts.map(({ v, icon: Icon }) => {
        const on = view === v;
        return (
          <button key={v} type="button" data-guide={`view-${v}`} aria-pressed={on} onClick={() => onView(v)}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors ${on ? "border-laurel/40 bg-laurel-soft text-ink" : "border-transparent text-muted hover:border-line hover:bg-stone hover:text-ink active:bg-stone-2"} cursor-pointer`}>
            <Icon size={18} aria-hidden />{VIEW_LABEL[v]}
          </button>
        );
      })}
    </div>
  );
}

/** The Monday brief's numbers as a filter. Reached by tapping one, and changeable here without going back. */
function FilterBar({ base, now, filter, onFilter }: { base: Item[]; now: Date | null; filter: BriefFilter | null; onFilter: (f: BriefFilter | null) => void }) {
  const f = copy.brief.paper.filter;
  const count = (k: BriefFilter) => applyFilter(base, k, now).length;
  const what = filter ? copy.brief.paper.stat[filter] : "";
  return (
    <div id="work-filter" data-land-name={what || f.all} className="mb-4 p-1 -m-1">
      <div role="group" aria-label={f.label} data-tour="filters" className="flex flex-wrap gap-1.5">
        {[null, ...BRIEF_FILTERS].map((k) => {
          const on = filter === k;
          return (
            <button key={k ?? "all"} type="button" aria-pressed={on} data-filter={k ?? "all"} onClick={() => onFilter(k)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors ${on ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-line-strong bg-raised text-ink hover:border-muted hover:bg-stone active:bg-stone-2"}`}>
              {k ? copy.brief.paper.stat[k] : f.all}
              {k && now ? <span className="tabular-nums text-muted">{count(k)}</span> : null}
            </button>
          );
        })}
      </div>
      {/* The live region is always mounted, so a change of filter is announced; the clear button sits outside it. */}
      <p className="mt-2 text-sm text-muted">
        <span role="status">{filter && now ? f.showing(count(filter), base.filter((i) => i.sealed === false).length, what.toLowerCase()) : ""}</span>
        {filter && now ? <>{" "}<button type="button" onClick={() => onFilter(null)} className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-laurel-ink">{f.clear}</button></> : null}
      </p>
    </div>
  );
}

export default function WorkPage() {
  const desk = useDesk();
  const now = useNow();
  const [view, setView] = useState<WorkView>("board");
  const filter = desk.workFilter;
  const filtering = !!filter;
  const lanes: { key: ItemStatus | "sealed"; name: string }[] = [
    { key: "open", name: copy.lanes.open }, { key: "in_progress", name: copy.lanes.inProgress },
    { key: "done", name: copy.lanes.done }, ...(filtering ? [] : [{ key: "sealed" as const, name: copy.lanes.sealed }]),
  ];
  const base = inProject(desk.items, desk.project);
  // A tapped brief number shows only the shareable cards it counted, so the list always agrees with the number.
  // Until the clock is known a filter shows nothing, never everything, so the first frame can not flash the unfiltered board.
  const items = filter && !now ? [] : applyFilter(base, filter, now);
  const inView = new Set(base.map((i) => i.id));
  const inLane = (k: ItemStatus | "sealed") => items.filter((i) => (k === "sealed" ? i.sealed : !i.sealed && i.status === k));
  const titleOf = (id: string) => desk.items.find((i) => i.id === id)?.title ?? "";
  const events: ItemEvent[] = Object.values(desk.history).flat().filter((e) => inView.has(e.itemId)).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 25);
  const undoable = new Set(Object.values(desk.lastEvent).filter(Boolean).map((e) => e!.id));

  // Drag and drop between the three open columns. Same move as the arrows; sealed cards and the sealed lane sit out.
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ItemStatus | null>(null);
  const [held, setHeld] = useState<{ id: string; lane: ItemStatus } | null>(null);
  const [said, setSaid] = useState("");
  const dragRef = useRef<string | null>(null);
  const movable = (id: string | null) => { const i = id ? desk.items.find((x) => x.id === id) : undefined; return i && !i.sealed ? i : undefined; };
  const drop = async (id: string, to: ItemStatus) => {
    const i = movable(id);
    if (!i) return;
    if (i.status === to) { setSaid(dragCopy.stayed(i.title)); return; }
    const ok = await desk.move(i, to);
    setSaid(ok ? dragCopy.dropped(i.title, laneName(to)) : dragCopy.stayed(i.title));
    // The card re-renders in its new column: keep keyboard focus on its handle.
    requestAnimationFrame(() => (document.querySelector(`[data-grab="${CSS.escape(id)}"]`) as HTMLElement | null)?.focus());
  };
  const dnd: DnD = {
    dragging, held,
    start: (i, e) => {
      dragRef.current = i.id;
      e.dataTransfer.effectAllowed = "move";
      // Only an opaque marker travels with the drag: no title, no id leaves the page.
      e.dataTransfer.setData("application/x-hrid-card", "1");
      setDragging(i.id);
    },
    end: () => { dragRef.current = null; setDragging(null); setOver(null); },
    blur: (i) => { if (held?.id === i.id) { setHeld(null); setSaid(dragCopy.cancelled); } },
    key: (i, e) => {
      // Holding Space auto-repeats: one press picks up, the next separate press drops.
      if (e.repeat) { if (e.key === " " || e.key === "Enter") e.preventDefault(); return; }
      const at = held?.id === i.id ? held : null;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!at) { setHeld({ id: i.id, lane: i.status }); setSaid(dragCopy.picked(i.title, laneName(i.status))); return; }
        setHeld(null); void drop(i.id, at.lane); return;
      }
      if (!at) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setHeld(null); setSaid(dragCopy.cancelled); return; }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const k = ORDER.indexOf(at.lane) + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1);
        const lane = ORDER[Math.max(0, Math.min(ORDER.length - 1, k))];
        setHeld({ id: i.id, lane });
        setSaid(dragCopy.over(laneName(lane)));
      }
    },
  };
  const laneDrop = (k: ItemStatus | "sealed") => k === "sealed" ? {} : {
    onDragOver: (e: DragEvent) => { if (!movable(dragRef.current)) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== k) setOver(k); },
    onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as Element).contains(e.relatedTarget as Node | null)) setOver((o) => (o === k ? null : o)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); const id = dragRef.current; dnd.end(); if (id) void drop(id, k); },
  };

  return (
    <>
      <PageHeader title={copy.work.title} subtitle={copy.work.subtitle} actions={<ProjectPicker />} />
      {desk.pendingShares.length ? (
        <Panel tone="sealed" title={copy.work.sharedWithYou} icon={Lock} className="mb-5">
          <div className="flex flex-wrap gap-2">
            {desk.pendingShares.map((v) => (
              <Button key={v.itemId} onClick={() => desk.acceptInvite(v.itemId)}>
                {v.from ? copy.desk.acceptInviteFrom(desk.nameOf(v.from)) : copy.desk.acceptInvite}
              </Button>
            ))}
          </div>
        </Panel>
      ) : null}
      <div data-advanced className="contents"><TopThree items={base} /></div>
      <ViewToggle view={view} onView={setView} />
      <FilterBar base={base} now={now} filter={filter} onFilter={desk.setWorkFilter} />
      <div data-work-grid className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {view === "map" ? <div className="min-w-0" data-guide="map"><PressureMap items={items} /></div> : view === "cards" ? <CardGrid items={items} /> : (
        <section aria-label={copy.regions.board.title} className={`grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 ${filtering ? "2xl:grid-cols-3" : "2xl:grid-cols-4"}`}>
          {lanes.map((lane) => {
            const list = inLane(lane.key);
            const sealedLane = lane.key === "sealed";
            const target = !sealedLane && (dragging ? over === lane.key : held?.lane === lane.key);
            const from = (dragging ? movable(dragging) : held ? movable(held.id) : undefined)?.status === lane.key;
            return (
              <div key={lane.key} data-lane={lane.key} {...laneDrop(lane.key)}
                className={`min-w-0 rounded-xl border p-3.5 transition-colors duration-150 ${sealedLane ? "border-porphyry-line bg-porphyry-soft" : target ? "border-laurel bg-laurel-soft" : "border-line bg-stone"}`}>
                <h2 className={`flex items-center gap-2 font-bold ${sealedLane ? "text-porphyry" : "text-ink"}`}>
                  {sealedLane ? <Lock size={16} aria-hidden /> : null}
                  {lane.name}
                  <span className="ml-auto text-sm font-medium text-muted tabular-nums"><CountUp value={list.length} /></span>
                </h2>
                {sealedLane ? <p className="mt-1 text-xs text-muted">{desk.viewerIsColleague ? copy.desk.sealedHiddenNote : copy.lanes.sealedNote}</p> : null}
                {target ? <p aria-hidden className="mt-1 text-sm font-semibold text-laurel-ink">{from ? dragCopy.sameLane : dragCopy.dropHere}</p> : null}
                {list.length === 0 ? <p className="mt-3 text-sm text-muted">{copy.desk.nothingInLane}</p> : (
                  <ul className="mt-3 flex flex-col gap-2.5">{list.map((i) => <ItemCard key={i.id} i={i} dnd={dnd} />)}</ul>
                )}
              </div>
            );
          })}
        </section>
        )}
        <p role="status" aria-live="polite" className="sr-only">{said}</p>
        <div data-advanced className="contents">
        <Panel title={copy.work.history} icon={History} id="history">
          {events.length === 0 ? <DeskEmpty>{copy.work.historyEmpty}</DeskEmpty> : (
            <ol className="flex flex-col">
              {events.map((e) => (
                <li key={e.id} className="grid grid-cols-[14px_minmax(0,1fr)_auto] gap-x-2.5 border-line py-2.5 [&+li]:border-t">
                  <span aria-hidden className="mt-1.5 size-3 rounded-full border-2 border-laurel" />
                  <div className="min-w-0">
                    <p className="text-sm text-ink">{eventText(e)}: &ldquo;{titleOf(e.itemId)}&rdquo;</p>
                    <p className="text-xs text-muted">{desk.nameOf(e.actor)}, {clock(e.at)}</p>
                  </div>
                  {undoable.has(e.id) ? (
                    <Button size="sm" className="self-start" icon={Undo2} disabled={desk.pending.has(`i:${e.itemId}`)} onClick={() => desk.undo(e)}>{copy.work.undo}</Button>
                  ) : <span />}
                </li>
              ))}
            </ol>
          )}
        </Panel>
        </div>
      </div>
    </>
  );
}
