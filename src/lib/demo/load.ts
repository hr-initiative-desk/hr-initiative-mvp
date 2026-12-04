// Loads the demo desk through the normal Repo methods (works on the local adapter and on Convex alike).
// Safe to run twice: the meeting has a fixed clientKey (R11), proposals are stored once per meeting (R12),
// and a repeated approval returns the first item (R13). Nothing here bypasses a rule.
import type { Repo } from "@/lib/data/repo";
import { Conflict, type ItemStatus } from "@/lib/data/types";
import { postPass } from "@/lib/extraction/postpass";
import { SEED_MEETING } from "@/lib/data/seed";
import { DEMO_EXTRACTION, DEMO_KEY, DEMO_PEOPLE, DEMO_PLAN } from "./script";

export type DemoResult = { approved: number; waiting: number; sealed: number };

/** The demo proposals after the real post-pass. */
export function demoProposals() {
  return postPass(DEMO_EXTRACTION, { notes: SEED_MEETING.notes, meetingDate: SEED_MEETING.meetingDate, knownPeople: DEMO_PEOPLE.map((p) => p.name) });
}

const PATH: Record<ItemStatus, ItemStatus[]> = { open: [], in_progress: ["in_progress"], done: ["in_progress", "done"] };

// One load per desk at a time: a second press (or ?demo=1 plus a click) joins the run already going.
const running = new Map<string, Promise<DemoResult>>();
export function loadDemo(repo: Repo, actor: string, workspaceId: string): Promise<DemoResult> {
  const key = `${actor}\u0000${workspaceId}`;
  const prior = running.get(key);
  if (prior) return prior;
  const run = loadOnce(repo, actor, workspaceId).finally(() => running.delete(key));
  running.set(key, run);
  return run;
}

async function loadOnce(repo: Repo, actor: string, workspaceId: string): Promise<DemoResult> {
  const meeting = await repo.saveMeeting(actor, workspaceId, { title: SEED_MEETING.title, notes: SEED_MEETING.notes, meetingDate: SEED_MEETING.meetingDate, clientKey: DEMO_KEY });
  const stored = await repo.saveProposals(actor, meeting.id, demoProposals());
  const out: DemoResult = { approved: 0, waiting: 0, sealed: 0 };
  for (const step of DEMO_PLAN) {
    const p = stored.find((s) => s.data.temp_id === step.temp_id);
    if (!p) continue;
    if (step.to === "review") { if (p.status === "open") out.waiting++; continue; }
    if (p.status === "rejected") continue;
    const fresh = p.status === "open";
    let item;
    try { item = await repo.acceptProposal(actor, p.id); } catch (e) { if (e instanceof Conflict) continue; throw e; }
    out.approved++;
    if (item.sealed) out.sealed++;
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
  return out;
}
