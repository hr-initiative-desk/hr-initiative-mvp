// The work behind POST /api/team/invites, kept free of Next and Clerk imports so it can be tested with fakes.
// Every Convex call runs as the signed-in owner (the route sets their Convex token), so the owner check, validation,
// rate limit and audit log all live in convex/team.ts. This file only talks to the sign-in provider.
import { landingUrl, INVITE_DAYS, TOKEN } from "./invite";

export type ProviderInvite = { id: string; url?: string | null };
export type Deps = {
  convex: { mutation(fn: string, args: Record<string, unknown>): Promise<unknown> };
  provider: {
    create(p: { emailAddress: string; redirectUrl: string; expiresInDays: number; notify: boolean; ignoreExisting: boolean }): Promise<ProviderInvite>;
    revoke(id: string): Promise<void>;
  };
  origin: string;
};
export type Out = { status: number; body: Record<string, unknown> };

const CODES: Record<string, number> = { AccessDenied: 403, NotFound: 404, Conflict: 409, Invalid: 400, RateLimited: 429 };
const ID = /^[a-z0-9]{1,64}$/i;

/** The ConvexError code, whether the error object came through convex/browser or was thrown directly. */
export function codeOf(e: unknown): string | null {
  let data: unknown = (e as { data?: unknown } | null)?.data;
  if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
  const c = (data as { code?: unknown } | undefined)?.code;
  return typeof c === "string" ? c : null;
}
/** Clerk API error codes on a thrown ClerkAPIResponseError. */
const providerCodes = (e: unknown): string[] => ((e as { errors?: { code?: string }[] } | null)?.errors ?? []).map((x) => x.code ?? "");

/** Ask the provider for a sign-up invitation and record what it made. A person who already has an account gets our own link. */
async function send(d: Deps, s: { id: string; token: string; email: string }): Promise<Out> {
  const redirectUrl = landingUrl(d.origin, s.token);
  const base = { emailAddress: s.email, redirectUrl, expiresInDays: INVITE_DAYS, notify: true };
  let made: ProviderInvite | null = null;
  try {
    made = await d.provider.create({ ...base, ignoreExisting: false });
  } catch (e) {
    const codes = providerCodes(e);
    if (codes.includes("form_identifier_exists")) {
      // They can already sign in: no sign-up email is needed, only the link that sets their role once they do.
      await d.convex.mutation("team:attachInvite", { id: s.id, clerkId: null, link: redirectUrl, emailed: false });
      return { status: 200, body: { id: s.id, link: redirectUrl, emailed: false, existing: true } };
    }
    if (codes.includes("duplicate_record")) {
      // An older invitation for this email exists (for example one sent from the provider's dashboard): send a fresh one anyway.
      try { made = await d.provider.create({ ...base, ignoreExisting: true }); } catch { made = null; }
    }
    if (!made) {
      await d.convex.mutation("team:failInvite", { id: s.id }).catch(() => undefined);
      return { status: 502, body: { error: "provider" } };
    }
  }
  let link = typeof made.url === "string" && made.url.startsWith("https://") ? made.url : redirectUrl;
  const clerkId = /^inv_[A-Za-z0-9]{1,60}$/.test(made.id) ? made.id : null;
  try {
    await d.convex.mutation("team:attachInvite", { id: s.id, clerkId, link, emailed: true });
  } catch (e) {
    // The email already went out. If Convex does not recognise the provider's sign-up host, keep the desk's own link instead.
    if (codeOf(e) !== "Invalid" || link === redirectUrl) throw e;
    link = redirectUrl;
    await d.convex.mutation("team:attachInvite", { id: s.id, clerkId, link, emailed: true });
  }
  return { status: 200, body: { id: s.id, link, emailed: true, existing: false } };
}

/** Cancel every provider invitation for an invite; true only when all of them were cancelled. */
async function revokeAll(d: Deps, ids: string[]): Promise<boolean> {
  const done = await Promise.all(ids.map((id) => d.provider.revoke(id).then(() => true, () => false)));
  return done.every(Boolean);
}

export async function handleInvite(raw: unknown, d: Deps): Promise<Out> {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  try {
    if (b.op === "create") {
      const s = (await d.convex.mutation("team:startInvite", {
        email: String(b.email ?? ""), name: String(b.name ?? ""), role: b.role === "owner" ? "owner" : "member",
        title: typeof b.title === "string" ? b.title : null,
      })) as { id: string; token: string; email: string };
      return await send(d, s);
    }
    if ((b.op === "resend" || b.op === "revoke") && typeof b.id === "string" && ID.test(b.id)) {
      if (b.op === "resend") {
        const s = (await d.convex.mutation("team:restartInvite", { id: b.id })) as { id: string; token: string; email: string; oldClerkId: string | null; oldClerkIds?: string[] };
        const providerOk = await revokeAll(d, s.oldClerkIds ?? (s.oldClerkId ? [s.oldClerkId] : []));
        const out = await send(d, s);
        return providerOk ? out : { ...out, body: { ...out.body, providerOk: false } };
      }
      const r = (await d.convex.mutation("team:revokeInvite", { id: b.id })) as { clerkId: string | null; clerkIds?: string[] };
      // The desk link is dead at once. If the provider could not cancel a sign-up ticket (the emailed one or any a copied link
      // made), say so: that ticket could still create an account.
      const providerOk = await revokeAll(d, r.clerkIds ?? (r.clerkId ? [r.clerkId] : []));
      return { status: 200, body: { id: b.id, revoked: true, providerOk } };
    }
    return { status: 400, body: { error: "Invalid" } };
  } catch (e) {
    const c = codeOf(e);
    return c && CODES[c] ? { status: CODES[c], body: { error: c } } : { status: 500, body: { error: "server" } };
  }
}

/** Deps for POST /api/team/invites/redeem. No sign-in: the invite token in the link is the only authority, and it is bound to one email. */
export type RedeemDeps = {
  /** team:inviteForLink, called with no identity. */
  lookup(token: string): Promise<{ open: false } | { open: true; email: string; name: string; emailOnly?: boolean }>;
  /** team:noteLinkTicket, so revoke and resend cancel this ticket too. */
  record(token: string, clerkId: string): Promise<unknown>;
  provider: Deps["provider"];
  origin: string;
};

/** Days a ticket made by the landing page lives. Short on purpose: it is made on demand, with no email, every time the link is opened. */
export const REDEEM_TICKET_DAYS = 1;

/** A link with no sign-up ticket (copied, pasted into WhatsApp, or sent before the fix) gets a fresh ticket for the invited email.
 *  Nothing is emailed. A person who already has an account is told to sign in, with the email filled in. */
export async function handleRedeem(raw: unknown, d: RedeemDeps): Promise<Out> {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const token = typeof b.token === "string" ? b.token : "";
  if (!TOKEN.test(token)) return { status: 200, body: { next: "closed" } };
  let inv: Awaited<ReturnType<RedeemDeps["lookup"]>>;
  try { inv = await d.lookup(token); } catch { return { status: 502, body: { error: "server" } }; }
  if (!inv.open) return { status: 200, body: { next: "closed" } };
  // Owner invites open only from the email: a forwarded or leaked link must never make someone an owner.
  if (inv.emailOnly) return { status: 200, body: { next: "email_only", email: inv.email } };
  const base = { emailAddress: inv.email, redirectUrl: landingUrl(d.origin, token), expiresInDays: REDEEM_TICKET_DAYS, notify: false };
  const signIn: Out = { status: 200, body: { next: "sign_in", email: inv.email } };
  let made: ProviderInvite | null = null;
  try {
    made = await d.provider.create({ ...base, ignoreExisting: false });
  } catch (e) {
    const codes = providerCodes(e);
    if (codes.includes("form_identifier_exists")) return signIn;
    // The emailed invitation is still pending for this address: a second one with no email is fine.
    if (codes.includes("duplicate_record")) { try { made = await d.provider.create({ ...base, ignoreExisting: true }); } catch { made = null; } }
    if (!made) return { status: 502, body: { error: "provider" } };
  }
  const url = typeof made.url === "string" && made.url.startsWith("https://") ? made.url : null;
  // Record it before handing it out. If the invite closed meanwhile (revoked, resent) or hit its cap, cancel the ticket at once.
  let kept = false;
  try { await d.record(token, made.id); kept = true; } catch (e) {
    await d.provider.revoke(made.id).catch(() => undefined);
    const c = codeOf(e);
    if (c === "NotFound") return { status: 200, body: { next: "closed" } };
    if (c === "RateLimited") return { status: 429, body: { error: "RateLimited" } };
  }
  if (!kept || !url) { if (kept) await d.provider.revoke(made.id).catch(() => undefined); return { status: 502, body: { error: "provider" } }; }
  return { status: 200, body: { next: "go", url } };
}
