// Loads the demo desk through the normal Repo methods (works on the local adapter and on Convex alike).
// Safe to run twice: the meeting has a fixed clientKey (R11), proposals are stored once per meeting (R12),
// and a repeated approval returns the first item (R13). Nothing here bypasses a rule.
import type { Repo } from "@/lib/data/repo";
import { AccessDenied, Conflict, type ItemStatus } from "@/lib/data/types";
import { postPass } from "@/lib/extraction/postpass";
import { DEMO_GOALS, DEMO_MEETINGS, DEMO_PEOPLE, DEMO_PROFILES, type DemoMeeting } from "./script";
import { cleanProfiles } from "@/lib/people/profiles";
import { DEMO_COMPANY } from "@/lib/data/company";
import { demoGoalsFor, demoMeetingsFor } from "./dates";
import { localDay } from "@/lib/guide/tasks";
import { withDemoTitles } from "./titles";

export type DemoResult = { approved: number; waiting: number; sealed: number };

/** One demo meeting's proposals after the real post-pass (the first meeting when none is given). */
export function demoProposals(m: DemoMeeting = DEMO_MEETINGS[0]) {
  return postPass(m.extraction, { notes: m.notes, meetingDate: m.meetingDate, knownPeople: DEMO_PEOPLE.map((p) => p.name) });
}

const PATH: Record<ItemStatus, ItemStatus[]> = { open: [], in_progress: ["in_progress"], done: ["in_progress", "done"] };

// One load per desk at a time: a second press (or ?demo=1 plus a click) joins the run already going.
const running = new Map<string, Promise<DemoResult>>();
/** Where a load is, for the progress card: meetings done of the total, then the people and dates step. */
export type DemoStep = { meetings: number; of: number; stage: "meetings" | "people" };
/** `today` (YYYY-MM-DD, the loader's local day) sets every demo date, so nothing on a fresh demo desk is overdue. */
export function loadDemo(repo: Repo, actor: string, workspaceId: string, onStep?: (s: DemoStep) => void, today: string = localDay()): Promise<DemoResult> {
  const key = `${actor}\u0000${workspaceId}`;
  const prior = running.get(key);
  if (prior) return prior;
  const run = loadOnce(repo, actor, workspaceId, today, onStep).finally(() => running.delete(key));
  running.set(key, run);
  return run;
}

async function loadOnce(repo: Repo, actor: string, workspaceId: string, today: string, onStep?: (s: DemoStep) => void): Promise<DemoResult> {
  const out: DemoResult = { approved: 0, waiting: 0, sealed: 0 };
  const meetings = demoMeetingsFor(DEMO_MEETINGS, today);
  const of = meetings.length;
  for (const [i, m] of meetings.entries()) { onStep?.({ meetings: i, of, stage: "meetings" }); await loadMeeting(repo, actor, workspaceId, m, out); }
  onStep?.({ meetings: of, of, stage: "people" });
  await loadProfiles(repo, actor, workspaceId);
  await loadGoals(repo, actor, workspaceId, today);
  await loadCompany(repo, actor, workspaceId);
  return out;
}

/** Names the demo company when the desk has none, so demo documents never print a blank company. Owners only. */
async function loadCompany(repo: Repo, actor: string, workspaceId: string) {
  if ((await repo.getCompany(actor, workspaceId).catch(() => "x")) !== "") return;
  try { await repo.setCompany(actor, workspaceId, DEMO_COMPANY); }
  catch (e) { if (!(e instanceof AccessDenied)) throw e; }
}

/** Adds the demo goal dates a desk does not have yet; a goal someone already set is left as it is. Owners only (R22). */
async function loadGoals(repo: Repo, actor: string, workspaceId: string, today: string) {
  const have = await repo.listGoals(actor, workspaceId).catch(() => null);
  if (!have) return;
  for (const g of demoGoalsFor(DEMO_GOALS, today)) {
    if (have.some((h) => h.project.toLowerCase() === g.project.toLowerCase())) continue;
    try { await repo.setGoal(actor, workspaceId, g.project, g.date); }
    catch (e) { if (e instanceof AccessDenied) return; throw e; }
  }
}

/** Adds the demo profiles a desk does not have yet; a profile someone already edited is left as it is.
 *  Only owners write profiles (R19), so a member loading the demo simply gets none. */
async function loadProfiles(repo: Repo, actor: string, workspaceId: string) {
  const have = await repo.listProfiles(actor, workspaceId);
  // A bare profile (no title and no areas, as "This is me" makes) counts as missing, so the demo team always gets its titles.
  const full = withDemoTitles(have, DEMO_PROFILES.map((p) => p.name));
  if (JSON.stringify(full) === JSON.stringify(cleanProfiles(have))) return;
  try { await repo.setProfiles(actor, workspaceId, full); }
  catch (e) { if (!(e instanceof AccessDenied)) throw e; }
}

async function loadMeeting(repo: Repo, actor: string, workspaceId: string, m: DemoMeeting, out: DemoResult) {
  const meeting = await repo.saveMeeting(actor, workspaceId, { title: m.title, notes: m.notes, meetingDate: m.meetingDate, clientKey: m.key, project: m.project });
  const stored = await repo.saveProposals(actor, meeting.id, demoProposals(m));
  const made = new Map<string, { id: string; fresh: boolean }>();
  for (const step of m.plan) {
    const p = stored.find((s) => s.data.temp_id === step.temp_id);
    if (!p) continue;
    if (step.to === "review") { if (p.status === "open") out.waiting++; continue; }
    if (p.status === "rejected") continue;
    const fresh = p.status === "open";
    let item;
    try { item = await repo.acceptProposal(actor, p.id); } catch (e) { if (e instanceof Conflict) continue; throw e; }
    out.approved++;
    if (item.sealed) out.sealed++;
    made.set(step.temp_id, { id: item.id, fresh });
    // Only a card this run just made is walked to its lane, so a second load never undoes someone's later move.
    if (!fresh) continue;
    let at: ItemStatus = item.status;
    for (const next of PATH[step.to]) {
      if (at === next) continue;
      try { item = await repo.moveItem(actor, item.id, next, { expected: at }); }
      catch (e) { if (e instanceof Conflict) break; throw e; } // someone moved it first: leave it where they put it
      at = item.status;
    }
  }
  // R17: "waits on" links, only on cards this run just made (a second load never overrides someone's later change).
  for (const [from, to] of m.links ?? []) {
    const a = made.get(from), b = made.get(to);
    if (!a?.fresh || !b) continue;
    try { await repo.setWaitsOn(actor, a.id, b.id); } catch (e) { if (e instanceof Conflict || e instanceof AccessDenied) continue; throw e; }
  }
}
