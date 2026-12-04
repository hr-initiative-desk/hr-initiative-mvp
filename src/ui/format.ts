// Small display helpers shared by the pages.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-15" -> "Dec 15". Anything else is returned unchanged; null stays null. */
export function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const mo = Number(m[2]) - 1;
  if (mo < 0 || mo > 11) return iso;
  return `${MONTHS[mo]} ${Number(m[3])}`;
}

/** Whole days from today (local) to an ISO date; negative when past. */
export function daysUntil(iso: string, now = new Date()): number {
  const [y, mo, d] = iso.split("-").map(Number);
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, mo - 1, d) - a) / 86_400_000);
}

export function clock(at: string): string {
  return new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
