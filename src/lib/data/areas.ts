// Areas (the HR function tag on a proposal or card). The nine built-in codes come from the extraction schema; a desk can add
// its own named areas in Settings. A card's hrFunction holds either a built-in code ("TA") or a custom area's name.
import { HrFunction } from "@/lib/extraction/schema";

export const BUILT_IN_AREAS: readonly string[] = HrFunction.options;
export const MAX_CUSTOM_AREAS = 20;
export const MAX_AREA_LENGTH = 40;

/** A custom area name, cleaned: NFC, no control or format characters, no < >, single spaces, 1 to 40 characters with a
 *  letter or digit, and not a built-in code. Returns null when it cannot be used. */
export function cleanArea(raw: string): string | null {
  const s = raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>\u2013\u2014]/gu, "").replace(/\s+/g, " ").trim();
  if (s.length < 1 || s.length > MAX_AREA_LENGTH || !/[\p{L}\p{N}]/u.test(s)) return null;
  if (BUILT_IN_AREAS.includes(s.toUpperCase())) return null;
  return s;
}

/** Cleans a whole list for saving: drops bad names and duplicates (case-insensitive), keeps order, caps at 20. */
export function cleanAreas(raw: string[]): string[] {
  const out: string[] = [];
  for (const r of raw) {
    const c = cleanArea(r);
    if (c && !out.some((x) => x.toLowerCase() === c.toLowerCase())) out.push(c);
  }
  return out.slice(0, MAX_CUSTOM_AREAS);
}

/** True when a card may be put in this area on a desk with these custom areas. */
export const isArea = (value: string, custom: readonly string[]) => BUILT_IN_AREAS.includes(value) || custom.includes(value);
