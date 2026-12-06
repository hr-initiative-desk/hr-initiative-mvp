// R-Tier 1. Which cards are the signed-in person's own. A card's owner is free text from the notes ("Fakhruddin Akbari"), and the
// sign-in name can be a handle ("applications.akbari"), so the two are tied only by an explicit link: a People profile whose
// userId is this account (set when someone accepts an invite, says "this is me", or an owner links it). A real display name also
// counts when it matches exactly. Never a first name, a last name or a short form on its own: a wrong "yours" hides work.
import { teamOf } from "./teams";
import { MAX_PROFILES, cleanProfile, cleanProfiles, upsertProfile, type Profile } from "./profiles";

/** Folds a name the same way profiles store it (src/lib/people/profiles.ts clean), then case and spaces. */
export const normName = (s: string) => s.normalize("NFKC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>\u2013\u2014]/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
/** How many names one account may link to itself (a person with an alias or two, never the whole team). */
export const MAX_CLAIMS = 3;

/** A display name that reads as a person's name: letters, spaces, apostrophes and hyphens. Not a handle, an email or an id. */
const looksLikeName = (s: string) => /^\p{L}[\p{L}\p{M}' -]*$/u.test(s.trim()) && /\p{L}/u.test(s);

/** The names (normalized) that mean this person on cards. */
export function myNames(me: { id: string; name: string | null }, profiles: readonly Profile[]): string[] {
  const out = new Set<string>();
  for (const p of profiles) if (p.userId && p.userId === me.id) out.add(normName(p.name));
  if (me.name && me.name !== me.id && looksLikeName(me.name)) {
    const n = normName(me.name);
    if (!profiles.some((p) => normName(p.name) === n && !!p.userId && p.userId !== me.id)) out.add(n);
  }
  return [...out];
}

export const isMine = (owner: string | null | undefined, names: readonly string[]) => !!owner && names.includes(normName(owner));

/** Names a person may claim as theirs: owners on shareable cards and profiles, minus any linked to another account. Sorted. */
export function claimable(items: readonly { ownerName: string | null; sealed: boolean }[], profiles: readonly Profile[], meId: string): string[] {
  const taken = new Set(profiles.filter((p) => p.userId && p.userId !== meId).map((p) => normName(p.name)));
  const byKey = new Map<string, string>();
  for (const p of profiles) if (!taken.has(normName(p.name))) byKey.set(normName(p.name), p.name.trim());
  for (const i of items) {
    if (i.sealed || !i.ownerName?.trim() || teamOf(i.ownerName)) continue;
    const k = normName(i.ownerName);
    if (!taken.has(k) && !byKey.has(k)) byKey.set(k, i.ownerName.replace(/\s+/g, " ").trim());
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

/** R23, shared by both stores: the profile list after `me` claims (or lets go of) `raw`. `cards` are every card on the desk; only
 *  unsealed ones count, so a claim never reveals a name that appears only on a sealed card. Calls `fail` (which must throw). */
export function claimInto(
  list: readonly Profile[], cards: readonly { ownerName: string | null; sealed: boolean }[], me: string, raw: string, claim: boolean,
  fail: (code: "AccessDenied" | "Conflict") => never,
): Profile[] {
  if (typeof raw !== "string" || raw.length > 200) return fail("AccessDenied");
  const k = normName(raw);
  if (!k) return fail("AccessDenied");
  const prof = list.find((p) => normName(p.name) === k);
  if (!claim) {
    if (!prof || prof.userId !== me) return fail("AccessDenied");
    return cleanProfiles(list.map((p) => (p === prof ? { name: p.name, title: p.title, areas: p.areas, startDate: p.startDate } : p)));
  }
  if (prof) {
    if (prof.userId && prof.userId !== me) return fail("Conflict");
    if (prof.userId !== me && list.filter((p) => p.userId === me).length >= MAX_CLAIMS) return fail("Conflict");
    return cleanProfiles(list.map((p) => (p === prof ? { ...p, userId: me } : p)));
  }
  if (list.filter((p) => p.userId === me).length >= MAX_CLAIMS || list.length >= MAX_PROFILES) return fail("Conflict");
  const onCard = cards.find((c) => !c.sealed && c.ownerName && !teamOf(c.ownerName) && normName(c.ownerName) === k);
  if (!onCard) return fail("AccessDenied");
  const made = cleanProfile({ name: onCard.ownerName!, title: null, areas: [], startDate: null, userId: me });
  if (!made) return fail("AccessDenied");
  return upsertProfile(list, made);
}

/** R24: a display name a person sets for themself. NFC, no control or format characters, no < > or long dashes, spaces folded;
 *  1 to 80 characters with at least one letter. Null when unusable. */
export function cleanDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>\u2013\u2014]/gu, "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= 80 && /\p{L}/u.test(s) ? s : null;
}

// Look-alike letters from Cyrillic and Greek folded to the Latin letter they imitate, so "Cy M\u043eore" cannot pose as "Cy Moore".
const LOOKALIKE: Record<string, string> = {
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x", "\u0456": "i", "\u0458": "j", "\u04bb": "h",
  "\u0455": "s", "\u043a": "k", "\u043c": "m", "\u0442": "t", "\u0432": "b", "\u043d": "h", "\u0491": "r",
  "\u03b1": "a", "\u03bf": "o", "\u03c1": "p", "\u03c4": "t", "\u03b9": "i", "\u03ba": "k", "\u03bd": "v", "\u03c5": "u", "\u03c7": "x", "\u03b5": "e",
};
/** A name's skeleton for "is this the same person's name": compatibility folded, accents and marks dropped, look-alikes folded,
 *  then letters only (spaces, dots, brackets and digits gone), lower case. */
export function nameSkeleton(s: string): string {
  return [...s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()].map((ch) => LOOKALIKE[ch] ?? ch).join("").replace(/[^\p{L}]/gu, "");
}

/** R24: true when `name` already means someone else: another member's display name, or a profile linked to another account.
 *  Compared by skeleton, and a name that contains another member's whole name ("Cy Moore (owner)") is refused too.
 *  A name on a card or an unlinked profile is free to take (the same first come rule as "This is me"; an owner fixes mistakes). */
export function nameTaken(name: string, me: string, otherMemberNames: readonly string[], profiles: readonly Profile[]): boolean {
  const k = nameSkeleton(name);
  const clash = (other: string) => { const o = nameSkeleton(other); return o.length > 0 && (o === k || (o.length >= 5 && k.includes(o))); };
  if (otherMemberNames.some(clash)) return true;
  return profiles.some((p) => !!p.userId && p.userId !== me && clash(p.name));
}
