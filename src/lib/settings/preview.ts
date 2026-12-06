// Read-only previews for Settings, so a guest (a coach, a judge) can see what the signed-in controls look like.
// Sample data only, nothing real: every read returns fixed fictional rows and every write is refused. The page also
// wraps these panels in a disabled fieldset, so no control can be pressed. Nothing here talks to a server.
import type { DeskBriefMail, DeskBriefSlack, DeskConnect } from "@/components/desk/DeskProvider";

const refuse = () => Promise.reject(new Error("Preview only"));
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const nextMonday = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return d.toISOString().slice(0, 10); };
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

export const previewBriefMail: DeskBriefMail = {
  get: async () => ({
    owner: true, live: true, myEmail: "sam@example.com",
    setup: { email: "people-team@example.com", enabled: true, tz: zone(), next: nextMonday() },
    history: [
      { id: "m2", kind: "scheduled", status: "sent", email: "people-team@example.com", cards: 14, held: 2, at: ago(24 * 6) },
      { id: "m1", kind: "now", status: "sent", email: "people-team@example.com", cards: 12, held: 2, at: ago(24 * 9) },
    ],
  }),
  save: refuse, turnOff: refuse, sendNow: refuse,
};

export const previewBriefSlack: DeskBriefSlack = {
  get: async () => ({
    owner: true,
    setup: { label: "#people-team", last4: "x7Qa", enabled: true, tz: zone(), next: nextMonday() },
    history: [{ id: "s1", kind: "scheduled", status: "sent", label: "#people-team", cards: 14, held: 2, at: ago(24 * 6) }],
  }),
  save: refuse, turnOff: refuse, postNow: refuse,
};

export const previewConnect: DeskConnect = {
  tokens: async () => [
    { id: "t1", label: "Claude Desktop", scope: "propose", prefix: "hrid_pk_3f9a", createdAt: ago(24 * 12), lastUsedAt: ago(5) },
    { id: "t2", label: "ChatGPT", scope: "read", prefix: "hrid_pk_81c2", createdAt: ago(24 * 4), lastUsedAt: ago(30) },
  ],
  calls: async () => [
    { id: "c1", tool: "list_my_commitments", ok: true, count: 6, at: ago(5), app: "Claude Desktop" },
    { id: "c2", tool: "propose_items", ok: true, count: 3, at: ago(26), app: "Claude Desktop" },
    { id: "c3", tool: "monday_brief", ok: true, count: 14, at: ago(30), app: "ChatGPT" },
  ],
  create: refuse, revoke: refuse,
};
