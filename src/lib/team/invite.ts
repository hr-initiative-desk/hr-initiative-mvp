// Team invites (Settings, owner only). Shared by the Convex functions, the /api/team/invites route and the panel,
// so the server and the screen clean an email, a name and a title the same way.
// Red line: an invite carries a role on the desk and a job title, never a score, a rating or a note about the person.

export type InviteRole = "owner" | "member";
export type InviteStatus = "pending" | "accepted" | "revoked" | "failed";
export type InviteView = {
  id: string; email: string; name: string; role: InviteRole; title: string | null; status: InviteStatus;
  createdAt: string; expiresAt: string; acceptedAt: string | null;
  /** The sign-up link (owner only). Null until the sign-in provider has made it, or for a finished invite. */
  link: string | null;
  /** True when the sign-in provider emailed it; false when only a link exists (for example the person already has an account). */
  emailed: boolean;
};

export const MAX_EMAIL = 254;
export const MAX_INVITE_NAME = 80;
export const MAX_INVITE_TITLE = 80;
/** Days an invite stays open (the provider's link and ours expire together). */
export const INVITE_DAYS = 7;
/** Invites (new or resent) one owner may send in an hour, and open invites one desk may hold. */
export const INVITES_PER_HOUR = 20;
export const MAX_OPEN_INVITES = 50;

// One @, no spaces or angle brackets, a dotted domain with a 2+ letter last label. Deliberately plain: the provider checks deliverability.
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** A lower-cased, trimmed email, or null when it is not one. */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.normalize("NFC").trim().toLowerCase();
  if (e.length < 3 || e.length > MAX_EMAIL || /[\p{Cc}\p{Cf}]/u.test(e)) return null;
  return EMAIL.test(e) ? e : null;
}

const cleanText = (raw: unknown, max: number): string | null => {
  if (typeof raw !== "string") return null;
  const s = raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>\u2013\u2014]/gu, "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= max && /[\p{L}\p{N}]/u.test(s) ? s : null;
};
export const cleanInviteName = (raw: unknown) => cleanText(raw, MAX_INVITE_NAME);
/** A title is optional: blank is null, anything unusable is "bad". */
export function cleanInviteTitle(raw: unknown): string | null | "bad" {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) return null;
  return cleanText(raw, MAX_INVITE_TITLE) ?? "bad";
}
export const isRole = (r: unknown): r is InviteRole => r === "owner" || r === "member";

/** The invite token travels in the link as ?invite=...; only its hash is stored. 32 random bytes, url-safe. */
export const TOKEN = /^inv_[A-Za-z0-9_-]{43}$/;
export function newInviteToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return `inv_${btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
export async function hashInviteToken(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Where an invite lands: /join, which opens sign-up (Clerk adds its ticket) or sign-in; the desk accepts the token after that. */
export const JOIN_PATH = "/join";
export function landingUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${JOIN_PATH}?invite=${encodeURIComponent(token)}`;
}

/** A short message to paste into WhatsApp or a text, for when email lands in spam. */
export function inviteMessage(i: { name: string; role: InviteRole }, desk: string, link: string, from: string): string {
  const first = i.name.split(" ")[0] || i.name;
  const as = i.role === "owner" ? "an owner" : "a teammate";
  return `Hi ${first}, ${from} invited you to ${desk} on HR Initiative Desk as ${as}. Open this link to set up your sign-in and you will land on the desk: ${link} (it works for ${INVITE_DAYS} days).`;
}
