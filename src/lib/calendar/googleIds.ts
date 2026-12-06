// Pure helpers for Google Calendar sync (testable without a server).
import type { Item } from "@/lib/data/types";

/** Google event ids use base32hex (0-9, a-v), 5 to 1024 characters. Hex is a subset, so a hash of our id always fits. */
export async function googleEventId(uid: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`hrid:${uid}`));
  return `hrid${[...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40)}`;
}

export type SyncCard = { uid: string; title: string; date: string; description?: string };

/** What Google gets: open, dated, standard cards only. A sealed card never leaves the desk for Google, not even as a placeholder. */
export function cardsForGoogle(items: readonly Item[]): SyncCard[] {
  return items
    .filter((i) => !i.sealed && i.status !== "done" && !!i.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(i.dueDate))
    .slice(0, 200)
    .map((i) => ({ uid: `card-${i.id}`, title: i.title.slice(0, 200), date: i.dueDate!, description: [i.ownerName ? `Owner: ${i.ownerName}` : null, i.project ? `Project: ${i.project}` : null, "From HR Initiative Desk"].filter(Boolean).join("\n") }));
}

/** Checks a sync body from the browser: a list of cards with a plain date and short text. */
export function parseSyncCards(v: unknown): SyncCard[] | null {
  if (!v || typeof v !== "object" || !Array.isArray((v as { cards?: unknown }).cards)) return null;
  const out: SyncCard[] = [];
  for (const c of (v as { cards: unknown[] }).cards.slice(0, 200)) {
    if (!c || typeof c !== "object") return null;
    const x = c as Record<string, unknown>;
    if (typeof x.uid !== "string" || !/^[\w.-]{1,120}$/.test(x.uid)) return null;
    if (typeof x.title !== "string" || !x.title.trim() || typeof x.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return null;
    out.push({ uid: x.uid, title: x.title.slice(0, 200), date: x.date, description: typeof x.description === "string" ? x.description.slice(0, 1000) : undefined });
  }
  return out;
}

export const nextDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

/** The sync options a browser may send: a reminder lead in minutes (or none) and whether to rewrite every event. */
export function parseSyncOptions(v: unknown): { alarm: number | null; force: boolean } {
  const o = (v && typeof v === "object" ? (v as { options?: unknown }).options : null) as { alarm?: unknown; force?: unknown } | null;
  const a = o?.alarm;
  const alarm = a === null ? null : typeof a === "number" && Number.isInteger(a) && a >= 0 && a <= 40_320 ? a : 15 * 60;
  return { alarm, force: o?.force === true };
}
