"use client";

// The ledger for one item: every change, newest first. Undo is a new line, never an erase.
import { copy } from "@/ui/copy";
import type { ItemEvent, ItemStatus } from "@/lib/data/types";
import { areaName } from "@/ui/kit";
import { shortDate } from "@/ui/format";

const lane = (s: ItemStatus | undefined) => (s === "in_progress" ? copy.lanes.inProgress : s === "done" ? copy.lanes.done : copy.lanes.open);

export function eventText(e: ItemEvent): string {
  switch (e.action) {
    case "created": return copy.events.created;
    case "moved": return copy.events.moved(lane(e.after?.status));
    case "sealed": return copy.events.sealed;
    case "unsealed": return copy.events.unsealed;
    case "undo": return copy.events.undo;
    case "invited": return copy.events.invited;
    case "linked": return copy.events.linked(Boolean(e.after?.waitsOn));
    case "area": return copy.events.area(areaName(e.after?.hrFunction ?? ""));
    case "due": return copy.events.due(shortDate(e.after?.dueDate ?? null));
    case "project": return copy.events.project(e.after?.project ?? null);
    case "owner": return copy.events.owner(e.after?.ownerName ?? null);
  }
}

export default function ItemHistory({ events, nameOf }: { events: ItemEvent[]; nameOf: (id: string) => string }) {
  const list = [...events].reverse();
  return (
    <ol className="mt-2 grid gap-1 rounded-lg border border-line bg-stone p-2 text-xs" aria-label={copy.desk.history}>
      {list.map((e) => (
        <li key={e.id} className="flex flex-wrap justify-between gap-x-3">
          <span className="text-ink">{eventText(e)}</span>
          <span className="text-muted">{copy.events.by(nameOf(e.actor), new Date(e.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</span>
        </li>
      ))}
    </ol>
  );
}
