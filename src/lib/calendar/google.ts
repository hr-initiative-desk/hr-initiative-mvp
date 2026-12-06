import "server-only";
// Google Calendar sync (Dec 6), off until switched on. Needs GOOGLE_CALENDAR_ENABLED=1, GOOGLE_CLIENT_ID and
// GOOGLE_CLIENT_SECRET (a Google Cloud OAuth web client; setup in docs/GOOGLE_CALENDAR.md), plus the connector vault secret.
// Same shape as the meeting connectors: the person's own Google sign-in, tokens sealed in an httpOnly cookie that belongs
// to the signed-in person, never stored in the shared database. Scope: calendar.events (events only, not other settings).
// Due dates become all-day events on the person's primary calendar, tagged with a private property so a later sync
// updates or removes exactly the events the desk made and nothing else. Sealed cards are never sent.
import { cookies } from "next/headers";
import { currentOwner } from "@/lib/connectors/session";
import { open, seal, vaultReady } from "@/lib/connectors/vault";
import { googleEventId, nextDay, type SyncCard } from "./googleIds";

const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOKE = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const COOKIE = "hrid_gcal";
const PENDING = "hrid_gcal_pending";
const TAG = "hridDesk";
const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

type GTokens = { access: string; refresh: string | null; expiresAt: number; owner: string; connectedAt: string };
type Pending = { state: string; back: string; owner: string };

/** On only when the flag and both keys are set, and the vault can seal tokens. */
export function googleEnabled(): boolean {
  return process.env.GOOGLE_CALENDAR_ENABLED === "1" && !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET && vaultReady();
}

export const redirectUri = (origin: string) => `${origin}/api/calendar/google/callback`;

export async function startUrl(origin: string, back: string): Promise<string> {
  const state = crypto.randomUUID();
  (await cookies()).set(PENDING, seal({ state, back, owner: await currentOwner() } satisfies Pending), { ...base, maxAge: 600 });
  const u = new URL(AUTH);
  u.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  u.searchParams.set("redirect_uri", redirectUri(origin));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", GOOGLE_SCOPE);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  return u.toString();
}

/** The sign-in round trip, only for the same person who started it. */
export async function takePending(): Promise<Pending | null> {
  const jar = await cookies();
  const p = open<Pending>(jar.get(PENDING)?.value);
  jar.delete(PENDING);
  return p && p.owner === (await currentOwner()) ? p : null;
}

async function tokenCall(form: Record<string, string>) {
  const res = await fetch(TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...form, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET! }) });
  if (!res.ok) throw new Error(`token_${res.status}`);
  return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope?: string };
}

async function save(t: GTokens) {
  const v = seal(t);
  if (v.length > 3_900) throw new Error("token_too_large");
  (await cookies()).set(COOKIE, v, { ...base, maxAge: 60 * 60 * 24 * 30 });
}

export async function finishSignIn(code: string, origin: string) {
  const t = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });
  // Google lets a person untick the calendar permission; without it every sync would fail quietly.
  if (t.scope && !t.scope.split(" ").includes(GOOGLE_SCOPE)) throw new Error("scope");
  await save({ access: t.access_token, refresh: t.refresh_token ?? null, expiresAt: Date.now() + t.expires_in * 1000, owner: await currentOwner(), connectedAt: new Date().toISOString() });
}

async function current(): Promise<GTokens | null> {
  const t = open<GTokens>((await cookies()).get(COOKIE)?.value);
  return t && t.owner === (await currentOwner()) ? t : null;
}

export async function googleStatus() {
  const t = googleEnabled() ? await current() : null;
  return { enabled: googleEnabled(), connected: !!t, connectedAt: t?.connectedAt ?? null };
}

/** A usable access token, refreshed a minute early. "reconnect": sign in again; "down": Google failed, try later. */
async function accessToken(): Promise<string | "reconnect" | "down"> {
  const t = await current();
  if (!t) return "reconnect";
  if (t.expiresAt - Date.now() > 60_000) return t.access;
  if (!t.refresh) return "reconnect";
  try {
    const r = await tokenCall({ grant_type: "refresh_token", refresh_token: t.refresh });
    await save({ ...t, access: r.access_token, expiresAt: Date.now() + r.expires_in * 1000 });
    return r.access_token;
  } catch (e) { return /token_(400|401)/.test(String(e)) ? "reconnect" : "down"; }
}
const usable = (t: string) => t !== "reconnect" && t !== "down";

/** Revokes whatever this browser holds (even a token another sign-in left behind), then forgets it. */
export async function disconnect() {
  const jar = await cookies();
  const t = open<GTokens>(jar.get(COOKIE)?.value);
  jar.delete(COOKIE);
  if (t) await fetch(REVOKE, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: t.refresh ?? t.access }) }).catch(() => undefined);
}

/** Events are tagged per person and site, so a preview, localhost and the live site never prune each other's events. */
async function scopeTag(origin: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${await currentOwner()}|${origin}`));
  return `due-${[...new Uint8Array(buf)].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

async function call(token: string, url: string, init: RequestInit = {}) {
  return fetch(url, { signal: AbortSignal.timeout(8_000), ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
}

type GEvent = { id: string; summary?: string; description?: string; status?: string; start?: { date?: string } };

/** Why Google refused, in a few words (its reason code when it gives one). Never includes card text. */
async function whyNot(r: Response): Promise<string> {
  const j = (await r.json().catch(() => null)) as { error?: { message?: string; errors?: { reason?: string }[] } } | null;
  const reason = j?.error?.errors?.[0]?.reason ?? j?.error?.message ?? "";
  return `${r.status}${reason ? ` ${String(reason).slice(0, 80)}` : ""}`;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Google answers a burst of writes with 403 rateLimitExceeded or 429; waiting and trying again clears it. */
const retryable = (status: number, why: string) => status === 429 || status >= 500 || (status === 403 && /rate|quota/i.test(why));

/** Null when the event is in place, else why not. */
async function upsert(token: string, id: string, body: Record<string, unknown>, until: number): Promise<string | null> {
  // status confirmed brings back an event the person deleted (Google keeps deleted ids as cancelled).
  const b = JSON.stringify({ ...body, status: "confirmed" });
  let why = "";
  for (let n = 0; n < 4; n++) {
    if (n) { if (Date.now() > until) break; await wait(500 * 2 ** (n - 1) + Math.random() * 300); }
    let res: Response;
    try {
      res = await call(token, `${API}/${id}`, { method: "PUT", body: b });
      if (res.status === 404) res = await call(token, API, { method: "POST", body: JSON.stringify({ ...body, id, status: "confirmed" }) });
      // Two writes at once can both miss on the PUT; the second create then answers 409, so update once more.
      if (res.status === 409) res = await call(token, `${API}/${id}`, { method: "PUT", body: b });
    } catch { why = "timeout"; continue; }
    if (res.ok) return null;
    why = await whyNot(res);
    if (!retryable(res.status, why)) break;
  }
  return why;
}

async function listTagged(token: string, tag: string): Promise<GEvent[] | null> {
  const out: GEvent[] = [];
  let page: string | undefined;
  for (let n = 0; n < 10; n++) {
    const q = new URLSearchParams({ privateExtendedProperty: `${TAG}=${tag}`, maxResults: "250", showDeleted: "false" });
    if (page) q.set("pageToken", page);
    const r = await call(token, `${API}?${q}`);
    if (!r.ok) return null;
    const j = (await r.json()) as { items?: GEvent[]; nextPageToken?: string };
    out.push(...(j.items ?? []));
    if (!j.nextPageToken) break;
    page = j.nextPageToken;
  }
  return out;
}

async function pool<T>(list: T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await f(list[i++]); }));
}

export type SyncOptions = { /** Minutes before the all-day event to pop up a reminder; null for none. */ alarm: number | null; /** Rewrite every event, not just the ones that changed (after a setting changes). */ force?: boolean };
export type SyncResult = { ok: true; added: number; removed: number; failed: number; reason?: string; unchanged: number } | { ok: false; why: "off" | "reconnect" | "down" };

/** Makes the person's calendar match these cards: adds or updates only what changed, and removes this site's desk events
 *  for cards no longer in the list. An empty list never prunes (a desk still loading must not wipe the calendar). */
export async function syncDueDates(cards: SyncCard[], origin: string, opts: SyncOptions = { alarm: 15 * 60 }): Promise<SyncResult> {
  if (!googleEnabled()) return { ok: false, why: "off" };
  const token = await accessToken();
  if (!usable(token)) return { ok: false, why: token as "reconnect" | "down" };
  const tag = await scopeTag(origin);
  const want = new Map<string, SyncCard>();
  for (const c of cards) want.set(await googleEventId(`${tag}:${c.uid}`), c);
  const have = await listTagged(token, tag);
  if (!have) return { ok: false, why: "down" };
  const byId = new Map(have.map((e) => [e.id, e]));
  let added = 0, failed = 0, removed = 0;
  let reason: string | undefined;
  // Stay inside the route's 60 s: stop starting writes after 45 s and count the rest as failed, so the browser still hears why.
  const until = Date.now() + 45_000;
  const changed = [...want].filter(([id, c]) => { const e = byId.get(id); return !!opts.force || !e || e.summary !== c.title || e.start?.date !== c.date || (e.description ?? "") !== (c.description ?? ""); });
  await pool(changed, 2, async ([id, c]) => {
    if (Date.now() > until) { failed++; reason ??= "time: Google was slow, press Sync now again"; return; }
    const bad = await upsert(token, id, {
      summary: c.title, description: c.description ?? "", start: { date: c.date }, end: { date: nextDay(c.date) }, transparency: "transparent",
      reminders: opts.alarm === null ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: "popup", minutes: opts.alarm }] },
      extendedProperties: { private: { [TAG]: tag } },
    }, until);
    if (!bad) added++; else { failed++; reason ??= bad; }
  });
  if (want.size && Date.now() < until) {
    const stale = have.filter((e) => !want.has(e.id));
    await pool(stale, 5, async (e) => { if ((await call(token, `${API}/${e.id}`, { method: "DELETE" })).ok) removed++; });
  }
  return { ok: true, added, removed, failed, unchanged: want.size - changed.length, ...(reason ? { reason } : {}) };
}

export type NewEvent = { title: string; start: string; end?: string; description?: string; url?: string;
  /** A stable key (for example the room's uid). With it, pressing add twice updates one event instead of making two. */
  uid?: string };

/** One timed event on the person's own calendar (the live room thread schedules rooms with this). Null when off or not connected. */
export async function createCalendarEvent(e: NewEvent): Promise<{ id: string; htmlLink: string } | null> {
  if (!googleEnabled()) return null;
  const token = await accessToken();
  if (!usable(token)) return null;
  const s = new Date(e.start);
  if (Number.isNaN(s.getTime())) return null;
  const en = e.end ? new Date(e.end) : new Date(s.getTime() + 30 * 60_000);
  const url = e.url && /^https:\/\//.test(e.url) ? e.url : undefined;
  // The link goes on the event once: skip it in the text when the description already carries it.
  const text = [e.description, url && !e.description?.includes(url) ? url : undefined].filter(Boolean).join("\n\n").slice(0, 2000);
  const body = {
    summary: e.title.slice(0, 200), description: text,
    start: { dateTime: s.toISOString() }, end: { dateTime: (en > s ? en : new Date(s.getTime() + 30 * 60_000)).toISOString() },
    ...(url ? { source: { title: "HR Initiative Desk", url } } : {}),
    extendedProperties: { private: { [TAG]: "room" } }, status: "confirmed",
  };
  let res: Response;
  if (e.uid) {
    // Same key, same event: update it, and create it with that id the first time (404).
    const id = await googleEventId(`room:${await currentOwner()}:${e.uid}`);
    res = await call(token, `${API}/${id}`, { method: "PUT", body: JSON.stringify(body) });
    if (res.status === 404) res = await call(token, API, { method: "POST", body: JSON.stringify({ ...body, id }) });
    // Two presses at once can both miss on the PUT; the second create then answers 409, so update once more.
    if (res.status === 409) res = await call(token, `${API}/${id}`, { method: "PUT", body: JSON.stringify(body) });
  } else {
    res = await call(token, API, { method: "POST", body: JSON.stringify(body) });
  }
  if (!res.ok) return null;
  const j = (await res.json()) as { id: string; htmlLink: string };
  return { id: j.id, htmlLink: j.htmlLink };
}

export type GoogleHealth = {
  enabled: boolean; connected: boolean; connectedAt: string | null;
  /** Google accepted our sign-in (refreshing it if it had expired). */
  access: "ok" | "reconnect" | "down" | null;
  /** A refresh token is held, so the connection survives past the hour. */
  refreshable: boolean;
  /** Could read this desk's events back from the calendar. */
  calendar: boolean | null;
  /** How many events this site has put on the calendar for this person. */
  events: number | null;
};

/** A read-only check of the connection: sign-in, calendar reach and how many events the desk has placed. Writes nothing. */
export async function googleHealth(origin: string): Promise<GoogleHealth> {
  const base: GoogleHealth = { enabled: googleEnabled(), connected: false, connectedAt: null, access: null, refreshable: false, calendar: null, events: null };
  if (!base.enabled) return base;
  const t = await current();
  if (!t) return base;
  const h = { ...base, connected: true, connectedAt: t.connectedAt, refreshable: !!t.refresh };
  const token = await accessToken();
  if (!usable(token)) return { ...h, access: token as "reconnect" | "down" };
  const have = await listTagged(token, await scopeTag(origin));
  return { ...h, access: "ok", calendar: have !== null, events: have ? have.length : null };
}
