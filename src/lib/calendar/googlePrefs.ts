// Google Calendar sync settings and the last result, kept in this browser per desk person (no card text, only counts).
export type GcalPrefs = {
  /** Push due dates again on their own when they change. */
  auto: boolean;
  /** Whose cards: everyone's open cards the person can read, or only the ones they own. */
  who: "all" | "mine";
  /** When the Google reminder pops up: the day before at 9 AM, two days before at 9 AM, or never. */
  remind: "day-before" | "two-days" | "none";
};
export type GcalLast = { at: string; ok: boolean; added: number; removed: number; failed: number; unchanged: number; reason?: string; why?: string };

export const DEFAULT_PREFS: GcalPrefs = { auto: true, who: "all", remind: "day-before" };
// All-day events: minutes count back from midnight starting the day, so 15 h = 9 AM the day before and 39 h = 9 AM two days before.
export const ALARM_MINUTES: Record<GcalPrefs["remind"], number | null> = { "day-before": 15 * 60, "two-days": 39 * 60, none: null };

const key = (k: "prefs" | "last", who: string) => `hrid-gcal-${k}:${who}`;
const read = <T,>(k: "prefs" | "last", who: string): T | null => { try { const v = localStorage.getItem(key(k, who)); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };

export function loadPrefs(who: string): GcalPrefs {
  const p = read<Partial<GcalPrefs>>("prefs", who) ?? {};
  return {
    auto: p.auto !== false,
    who: p.who === "mine" ? "mine" : "all",
    remind: p.remind === "two-days" || p.remind === "none" ? p.remind : "day-before",
  };
}
export const savePrefs = (who: string, p: GcalPrefs) => { try { localStorage.setItem(key("prefs", who), JSON.stringify(p)); } catch { /* stays in memory only */ } };
export const loadLast = (who: string): GcalLast | null => read<GcalLast>("last", who);
export const saveLast = (who: string, l: GcalLast) => { try { localStorage.setItem(key("last", who), JSON.stringify(l)); } catch { /* none */ } };
