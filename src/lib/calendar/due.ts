// Card due dates as calendar events. Sealed cards go out with no title, owner or quote: a calendar is often shared or
// synced to a phone lock screen, which is outside the desk's sealed lane. Done cards and cards without a date are left out.
import type { Item } from "@/lib/data/types";
import type { IcsEvent } from "./ics";

export const SEALED_EVENT_TITLE = "Private HR card due";

/** 9 AM the day before an all-day due date (minutes before midnight of the due day). */
export const DAY_BEFORE_9AM = 15 * 60;

export function dueEvents(items: readonly Item[], opts: { origin?: string; alarmMinutes?: number } = {}): IcsEvent[] {
  const link = opts.origin ? `${opts.origin.replace(/\/$/, "")}/work` : undefined;
  return items
    .filter((i) => i.status !== "done" && !!i.dueDate)
    .map((i): IcsEvent => i.sealed
      ? { uid: `card-${i.id}`, title: SEALED_EVENT_TITLE, date: i.dueDate!, private: true, url: link, alarmMinutes: opts.alarmMinutes }
      : {
          uid: `card-${i.id}`,
          title: i.title,
          date: i.dueDate!,
          description: [i.ownerName ? `Owner: ${i.ownerName}` : "Owner: not set", i.project ? `Project: ${i.project}` : null, "From HR Initiative Desk"].filter(Boolean).join("\n"),
          url: link,
          alarmMinutes: opts.alarmMinutes,
        });
}
