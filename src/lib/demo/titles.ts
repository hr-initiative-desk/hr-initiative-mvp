// Demo titles (Mo, Dec 6): the fictional demo team always has its titles and areas, so the desk can suggest an owner by title
// or area when the notes name no one. A desk that loaded the demo before profiles existed, or whose demo was loaded by a
// member (only owners write profiles), showed "No title yet" for all of them.
// Only the fictional names in DEMO_PROFILES are filled, and only where the desk has nothing better: no profile, or a bare one
// (no title and no areas, as "This is me" makes). A title or area someone set is never changed, and a real person who is not
// in the demo is never given one. The result is the same every time for the same input (no clock, no randomness).
import { DEMO_PROFILES } from "./script";
import { cleanProfiles, type Profile } from "@/lib/people/profiles";

const key = (n: string) => n.replace(/\s+/g, " ").trim().toLowerCase();

/** The desk's profiles with the demo team's titles and areas filled in where they are missing. Pure and deterministic. */
export function withDemoTitles(profiles: readonly Profile[], namesOnDesk: Iterable<string | null | undefined>): Profile[] {
  const present = new Set<string>();
  for (const n of namesOnDesk) if (n) present.add(key(n));
  for (const p of profiles) present.add(key(p.name));
  // A desk with three or more of the demo team on it holds the demo, so the whole demo team joins (Noor is named in no
  // meeting on purpose: she is who the desk suggests for work nobody took). Below that, only names on the desk are filled.
  // Below three, it is not a demo desk, so nothing is filled: a real teammate who happens to share one demo name keeps a blank.
  if (DEMO_PROFILES.filter((d) => present.has(key(d.name))).length < 3) return [...profiles];
  for (const d of DEMO_PROFILES) present.add(key(d.name));
  const byName = new Map(profiles.map((p) => [key(p.name), p]));
  let changed = false;
  const out = [...profiles];
  for (const d of DEMO_PROFILES) {
    const k = key(d.name);
    if (!present.has(k)) continue;
    const had = byName.get(k);
    if (!had) { out.push({ ...d }); changed = true; continue; }
    // A profile someone claimed ("This is me") belongs to a real account: never give it a demo title.
    if (had.title || had.areas.length || had.userId) continue;
    out[out.indexOf(had)] = { ...had, title: d.title, areas: [...d.areas], startDate: had.startDate ?? d.startDate };
    changed = true;
  }
  return changed ? cleanProfiles(out) : [...profiles];
}

/** True when a profile's title and areas come from the demo fill, not from the desk (used to word the People page honestly). */
export const isDemoFill = (stored: readonly Profile[], p: Profile) => {
  const had = stored.find((x) => key(x.name) === key(p.name));
  return !!p.title && (!had || (!had.title && !had.areas.length)) && DEMO_PROFILES.some((d) => key(d.name) === key(p.name));
};
