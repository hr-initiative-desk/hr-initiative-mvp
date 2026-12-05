// The work behind POST /api/team/invites, kept free of Next and Clerk imports so it can be tested with fakes.
// Every Convex call runs as the signed-in owner (the route sets their Convex token), so the owner check, validation,
// rate limit and audit log all live in convex/team.ts. This file only talks to the sign-in provider.
import { landingUrl, INVITE_DAYS } from "./invite";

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
        const s = (await d.convex.mutation("team:restartInvite", { id: b.id })) as { id: string; token: string; email: string; oldClerkId: string | null };
        let providerOk = true;
        if (s.oldClerkId) await d.provider.revoke(s.oldClerkId).catch(() => { providerOk = false; });
        const out = await send(d, s);
        return providerOk ? out : { ...out, body: { ...out.body, providerOk: false } };
      }
      const r = (await d.convex.mutation("team:revokeInvite", { id: b.id })) as { clerkId: string | null };
      // The desk link is dead at once. If the provider could not cancel its sign-up ticket, say so: that ticket could still create an account.
      let providerOk = true;
      if (r.clerkId) await d.provider.revoke(r.clerkId).catch(() => { providerOk = false; });
      return { status: 200, body: { id: b.id, revoked: true, providerOk } };
    }
    return { status: 400, body: { error: "Invalid" } };
  } catch (e) {
    const c = codeOf(e);
    return c && CODES[c] ? { status: CODES[c], body: { error: c } } : { status: 500, body: { error: "server" } };
  }
}
