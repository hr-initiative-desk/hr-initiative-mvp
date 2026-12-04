import { copy } from "@/ui/copy";

// Time-of-day greeting for the desk. Pure, so it is easy to test; the component passes the browser's local time.
export type DayPart = "morning" | "afternoon" | "evening";

/** 5:00 to 11:59 morning, 12:00 to 17:59 afternoon, everything else evening (late nights read as evening, not "night"). */
export function dayPart(hour: number): DayPart {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  return "evening";
}

/** First word of a display name, trimmed and capped, or null when there is nothing usable. */
export function firstName(full: string | null | undefined): string | null {
  const word = (full ?? "").trim().split(/\s+/)[0] ?? "";
  if (!word || word.includes("@")) return null;
  return word.slice(0, 40);
}

export function greeting(hour: number, name?: string | null): string {
  const first = firstName(name);
  return first ? `${copy.greeting[dayPart(hour)]}, ${first}` : copy.greeting[dayPart(hour)];
}

/** "Friday, December 4" in the viewer's locale settings, without the year. */
export function todayLabel(d: Date, locale = "en-US"): string {
  return d.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" });
}
