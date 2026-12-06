// People profiles (R19): who someone is on the desk, written by a desk owner. Title, the areas they own and a start date.
// Red line: a profile describes a role, never a person's performance. There is no score, rating, rank or note field here,
// and nothing in the app computes one from a profile. Start date is shown as tenure for context only; no rule reads it.
import { cleanArea, BUILT_IN_AREAS } from "@/lib/data/areas";

export type Profile = {
  /** The name as it appears on cards. One profile per name (case-insensitive). */
  name: string;
  /** Job title, free text ("Benefits partner"). */
  title: string | null;
  /** Areas this person owns: built-in codes ("TR") or the desk's custom area names. */
  areas: string[];
  /** ISO yyyy-mm-dd, or null when unknown. */
  startDate: string | null;
  /** The signed-in account this profile belongs to, when known (lets the avatar use their sign-in picture). */
  userId?: string | null;
  /** True when a desk owner marked this person as the lead of their team (R26). Used only to suggest an owner for a card a team owns. */
  lead?: boolean;
};

export const MAX_PROFILES = 200;
export const MAX_PROFILE_NAME = 80;
export const MAX_TITLE = 80;
export const MAX_PROFILE_AREAS = 6;

const clean = (raw: unknown, max: number): string | null => {
  if (typeof raw !== "string") return null;
  const s = raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>\u2013\u2014]/gu, "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= max && /[\p{L}\p{N}]/u.test(s) ? s : null;
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (d: unknown): string | null => {
  if (typeof d !== "string" || !ISO.test(d)) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d ? null : d;
};

/** One profile cleaned for saving, or null when it has no usable name. Areas: built-in codes (any case) or a cleaned custom name. */
export function cleanProfile(raw: Partial<Profile> | null | undefined): Profile | null {
  if (!raw) return null;
  const name = clean(raw.name, MAX_PROFILE_NAME);
  if (!name) return null;
  const areas: string[] = [];
  for (const a of Array.isArray(raw.areas) ? raw.areas : []) {
    if (typeof a !== "string") continue;
    const code = a.trim().toUpperCase();
    const v = BUILT_IN_AREAS.includes(code) ? code : cleanArea(a);
    if (v && !areas.some((x) => x.toLowerCase() === v.toLowerCase())) areas.push(v);
  }
  const userId = typeof raw.userId === "string" && raw.userId.length > 0 && raw.userId.length <= 200 ? raw.userId : null;
  return { name, title: clean(raw.title, MAX_TITLE), areas: areas.slice(0, MAX_PROFILE_AREAS), startDate: validDate(raw.startDate), ...(userId ? { userId } : {}), ...(raw.lead === true ? { lead: true } : {}) };
}

/** A whole list for saving: bad rows dropped, one per name (the later row wins, so an edit replaces), capped at 200. */
export function cleanProfiles(raw: readonly (Partial<Profile> | null | undefined)[]): Profile[] {
  const byName = new Map<string, Profile>();
  for (const r of raw) {
    const p = cleanProfile(r);
    if (!p) continue;
    const k = p.name.toLowerCase();
    byName.delete(k); // keep the newest at the end
    byName.set(k, p);
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_PROFILES);
}

/** Puts one profile into a list (replacing any with the same name), for an owner's single edit. */
export const upsertProfile = (list: readonly Profile[], p: Profile) => cleanProfiles([...list.filter((x) => x.name.toLowerCase() !== p.name.toLowerCase()), p]);

export const profileFor = (list: readonly Profile[], name: string | null | undefined) =>
  name ? list.find((p) => p.name.toLowerCase() === name.replace(/\s+/g, " ").trim().toLowerCase()) ?? null : null;

/** "AB" from "Ada Byron", "M" from "Madonna". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? [...parts[parts.length - 1]][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/** A stable tint (0 to 8) for a name's avatar. It is decoration only; the name is always shown next to it. */
export function tintOf(name: string): number {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h % 9;
}

/** Whole years and months since a start date, or null. A date in the future is "starts" (negative), returned as null months. */
export function tenure(startDate: string | null, today: string): { years: number; months: number } | null {
  if (!startDate || !ISO.test(startDate) || !ISO.test(today) || startDate > today) return null;
  const [y1, m1, d1] = startDate.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months < 0) months = 0;
  return { years: Math.floor(months / 12), months: months % 12 };
}
