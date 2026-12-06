// The invite panel's data source. Live: Convex lists invites (owner only) and /api/team/invites sends them through the
// sign-in provider. Guest demo: a browser-only preview that never emails anyone, so judges can see the flow.
import { cleanEmail, cleanInviteName, cleanInviteTitle, INVITE_DAYS, landingUrl, newInviteToken, type InviteRole, type InviteView } from "./invite";

export type InviteInput = { email: string; name: string; role: InviteRole; title: string | null };
/** providerOk false (resend): the old sign-up email link may still work at the provider. */
export type SendResult = { ok: true; id: string; link: string; emailed: boolean; existing: boolean; providerOk?: boolean } | { ok: false; error: string };
export type InviteApi = {
  /** True for the guest preview: nothing is emailed and nobody can use the link. */
  demo: boolean;
  list(): Promise<InviteView[]>;
  send(i: InviteInput): Promise<SendResult>;
  resend(id: string): Promise<SendResult>;
  /** providerOk false: the desk link is dead, but the sign-in provider did not confirm it cancelled its own sign-up ticket. */
  revoke(id: string): Promise<{ ok: true; providerOk: boolean } | { ok: false; error: string }>;
};

async function post(body: Record<string, unknown>): Promise<Record<string, unknown> & { _status: number }> {
  try {
    const r = await fetch("/api/team/invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ...j, _status: r.status };
  } catch { return { error: "other", _status: 0 }; }
}
const asSend = (j: Record<string, unknown> & { _status: number }): SendResult =>
  j._status === 200 && typeof j.id === "string" && typeof j.link === "string"
    ? { ok: true, id: j.id, link: j.link, emailed: j.emailed === true, existing: j.existing === true, providerOk: j.providerOk !== false }
    : { ok: false, error: typeof j.error === "string" ? j.error : "other" };

export function liveInvites(list: () => Promise<InviteView[]>): InviteApi {
  return {
    demo: false,
    list,
    send: async (i) => asSend(await post({ op: "create", ...i })),
    resend: async (id) => asSend(await post({ op: "resend", id })),
    revoke: async (id) => { const j = await post({ op: "revoke", id }); return j._status === 200 ? { ok: true, providerOk: j.providerOk !== false } : { ok: false, error: typeof j.error === "string" ? j.error : "other" }; },
  };
}

const KEY = "hrid-guest-invites-v1";
export function guestInvites(storage: Storage | undefined, origin: string): InviteApi {
  const read = (): InviteView[] => { try { const v = JSON.parse(storage?.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (v: InviteView[]) => { try { storage?.setItem(KEY, JSON.stringify(v.slice(0, 50))); } catch { /* preview only */ } };
  const fresh = (): Pick<InviteView, "createdAt" | "expiresAt" | "link"> => {
    const now = Date.now();
    return { createdAt: new Date(now).toISOString(), expiresAt: new Date(now + INVITE_DAYS * 86_400_000).toISOString(), link: landingUrl(origin, newInviteToken()) };
  };
  return {
    demo: true,
    list: async () => read(),
    send: async (i) => {
      const email = cleanEmail(i.email); const name = cleanInviteName(i.name); const title = cleanInviteTitle(i.title);
      if (!email || !name || title === "bad") return { ok: false, error: "Invalid" };
      const all = read();
      if (all.some((x) => x.email === email && x.status === "pending")) return { ok: false, error: "Conflict" };
      const v: InviteView = { id: `g${Date.now().toString(36)}`, email, name, role: i.role, title, status: "pending", acceptedAt: null, emailed: false, ...fresh() };
      write([v, ...all]);
      return { ok: true, id: v.id, link: v.link!, emailed: false, existing: false };
    },
    resend: async (id) => {
      const all = read(); const v = all.find((x) => x.id === id);
      if (!v) return { ok: false, error: "NotFound" };
      Object.assign(v, { status: "pending" }, fresh());
      write(all);
      return { ok: true, id, link: v.link!, emailed: false, existing: false };
    },
    revoke: async (id) => { const all = read(); const v = all.find((x) => x.id === id); if (v) { v.status = "revoked"; v.link = null; } write(all); return { ok: true, providerOk: true }; },
  };
}
