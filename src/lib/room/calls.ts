// Live room invites waiting for this person ("join the room"). One small store in the tab, so the toast on every page and Sprig's
// pop-out window show the same invites and a dismiss in one place clears both. Real invites come from the server for signed-in
// people; sample invites (guests and the demo) are added in the tab and say so.
export type RoomCall = { id: string; from: string; at: number; startsAt?: number | null; sample?: boolean };

let calls: RoomCall[] = [];

const HOUR = 3_600_000;
/** Showing now: a join-now invite for 2 hours after it was sent; a scheduled one from a day before its start to an hour after. */
export const showing = (c: RoomCall, now: number) =>
  c.sample || (c.startsAt == null ? c.at > now - 2 * HOUR && c.at <= now + 5 * 60_000 : c.startsAt - 24 * HOUR < now && now < c.startsAt + HOUR);
/** Due first: anything open now (newest first), then scheduled ones by start time. */
const dueAt = (c: RoomCall, now: number) => (c.startsAt != null && c.startsAt > now + 15 * 60_000 ? c.startsAt : null);
const byDue = (now: number) => (a: RoomCall, b: RoomCall) => {
  const da = dueAt(a, now), db = dueAt(b, now);
  if (da === null && db === null) return b.at - a.at;
  if (da === null) return -1;
  if (db === null) return 1;
  return da - db;
};
const dismissed = new Set<string>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const subscribeCalls = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getCalls = () => calls;
const EMPTY: RoomCall[] = [];
export const getServerCalls = () => EMPTY;

/** Adds or refreshes invites; one the person dismissed in this tab stays away. At most 5, newest first. */
export function putCalls(next: RoomCall[], source: "server" | "sample") {
  const keep = calls.filter((c) => (source === "server" ? c.sample : !c.sample));
  const merged = [...next.filter((c) => !dismissed.has(c.id)), ...keep];
  const seen = new Set<string>();
  const out = merged.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true))).sort(byDue(Date.now())).slice(0, 5);
  if (out.length === calls.length && out.every((c, i) => c === calls[i] || (c.id === calls[i].id && c.at === calls[i].at && c.from === calls[i].from && c.startsAt === calls[i].startsAt))) return;
  calls = out;
  emit();
}

export function addSampleCall(from: string, now = Date.now()) {
  // One sample at a time: a second press replaces it, so Later never just reveals another.
  putCalls([{ id: `sample-${now}-${Math.random().toString(36).slice(2, 7)}`, from, at: now, sample: true }], "sample");
}

/** Where a real invite's Join or Later is recorded (the server), so it stops showing on the person's other devices too. */
let answerer: ((id: string) => Promise<boolean>) | null = null;
const unsent = new Set<string>();
const sendAnswer = (id: string) => {
  if (!answerer) { unsent.add(id); return; }
  unsent.delete(id);
  // If the server did not take it, the invite may come back on the next update rather than vanish here only.
  void answerer(id).then((ok) => { if (!ok) dismissed.delete(id); });
};
export const setAnswerer = (f: ((id: string) => Promise<boolean>) | null) => { answerer = f; if (f) [...unsent].forEach(sendAnswer); };

export function dismissCall(id: string) {
  dismissed.add(id);
  const c = calls.find((x) => x.id === id);
  if (c && !c.sample) sendAnswer(id);
  const next = calls.filter((c) => c.id !== id);
  if (next.length !== calls.length) { calls = next; emit(); }
}

/** Test hook: empties the store. */
export function resetCalls() { calls = []; dismissed.clear(); unsent.clear(); answerer = null; emit(); }
