// The company a desk works for (Mo, Dec 6): documents print it on every page, so a blank reads as a step nobody asked for.
// One name per desk, set by an owner, read by every member. Plain text, at most 120 characters, no control characters.

export const MAX_COMPANY = 120;
/** The guest demo desk's company. Fictional. */
export const DEMO_COMPANY = "Outskill International";
/** The shared signed-in team desk's company until an owner sets one (Mo's team). */
export const TEAM_COMPANY = "CrackedHR Intl";

/** A cleaned company name, or null when it is blank or too long. */
export function companyName(raw: string): string | null {
  const v = raw.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim();
  if (!v || v.length > MAX_COMPANY) return null;
  return v;
}
