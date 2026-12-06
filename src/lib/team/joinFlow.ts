// Where an invite link sends a person, kept free of React and Clerk so every path can be unit tested.
// The bug this fixes (Dec 6): copied and WhatsApp links were the desk's own /join?invite=... link with no sign-up ticket,
// so /join opened sign-in and a new email got "Couldn't find your account". Now a link without a ticket fetches a fresh one.
import { TOKEN } from "./invite";

export const INVITE_KEY = "hrid-invite-token";
const TRIED_KEY = "hrid-invite-tried";

/** What /join shows next. */
export type JoinStep =
  | { kind: "signed_in" } // the desk provider accepts the invite; go home
  | { kind: "sign_up" } // a sign-up ticket is in the address: the prebuilt sign-up reads it and fills the email
  | { kind: "sign_in" } // no invite at all, or the ticket says this email already has an account
  | { kind: "redeem" } // an invite token but no ticket: ask the server for a fresh ticket
  | { kind: "stuck" }; // we already went for a ticket for this token and came back without one: do not loop

export function joinStep(s: { signedIn: boolean; ticket: boolean; status: string | null; token: boolean; tried: boolean }): JoinStep {
  if (s.signedIn) return { kind: "signed_in" };
  if (s.ticket) return { kind: s.status === "sign_in" ? "sign_in" : "sign_up" };
  if (!s.token) return { kind: "sign_in" };
  return { kind: s.tried ? "stuck" : "redeem" };
}

/** Any page opened with ?invite=... (old links pointed at "/") belongs on /join; null when the address is already right. */
export function joinRedirect(href: string): string | null {
  const u = new URL(href);
  if (u.pathname === "/join") return null;
  if (!u.searchParams.has("invite") && !u.searchParams.has("__clerk_ticket")) return null;
  return `/join${u.search}${u.hash}`;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const safe = <T>(f: () => T, fallback: T): T => { try { return f(); } catch { return fallback; } };

/** The invite token from the address, else from this tab's storage (it is moved there so it survives the sign-up round trip). */
export function peekInviteToken(href: string, store: Store | null): string | null {
  const t = new URL(href).searchParams.get("invite");
  if (t && TOKEN.test(t)) return t;
  const s = store ? safe(() => store.getItem(INVITE_KEY), null) : null;
  return s && TOKEN.test(s) ? s : null;
}

/** We fetch a ticket for a token at most once a minute per tab, so a provider that comes back without one cannot loop us, but a
 *  person who backed out of sign-up and opens the link again a minute later still gets a fresh one. */
export const REDEEM_RETRY_MS = 60_000;
export function triedRedeem(token: string, store: Store | null, now = Date.now()): boolean {
  if (!store) return false;
  const v = safe(() => store.getItem(TRIED_KEY), null);
  if (!v) return false;
  const [t, at] = v.split("|");
  return t === token && now - Number(at) < REDEEM_RETRY_MS;
}
export const markRedeem = (token: string, store: Store | null, now = Date.now()) => { if (store) safe(() => store.setItem(TRIED_KEY, `${token}|${now}`), undefined); };
export const clearRedeem = (store: Store | null) => { if (store) safe(() => store.removeItem(TRIED_KEY), undefined); };

/** What POST /api/team/invites/redeem answers. */
export type RedeemAnswer =
  | { next: "go"; url: string } // open the provider's sign-up link; it comes back to /join with a ticket
  | { next: "sign_in"; email: string } // this email already has an account
  | { next: "email_only"; email: string } // an owner invite: it opens only from the invite email
  | { next: "closed" }; // expired, used, revoked, replaced by a resend, or never existed

export function readRedeem(raw: unknown): RedeemAnswer | null {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (b.next === "closed") return { next: "closed" };
  if (b.next === "sign_in" && typeof b.email === "string") return { next: "sign_in", email: b.email };
  if (b.next === "email_only" && typeof b.email === "string") return { next: "email_only", email: b.email };
  if (b.next === "go" && typeof b.url === "string" && /^https:\/\//.test(b.url)) return { next: "go", url: b.url };
  return null;
}
