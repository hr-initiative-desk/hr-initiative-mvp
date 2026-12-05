// The built-in planner: the same tools and the same finish shape, with no model. Runs when no AI key is set or the model fails,
// so the agent always does something useful. Deterministic, so it is tested exactly.
import { followUps, listCards, projectStatus, type AgentCard, type Finish } from "./tools";
import type { Step } from "./run";

const ref = (c: { ref: string }) => c.ref;

export function localPlan(goal: string, board: AgentCard[], today: string): { steps: Step[]; finish: Finish } {
  const steps: Step[] = [];
  const call = <T>(tool: string, args: Record<string, unknown>, fn: () => T[]): T[] => { const r = fn(); steps.push({ tool, args, count: r.length }); return r; };
  const g = goal.toLowerCase();
  const projects = call("project_status", {}, () => projectStatus(board, {}, today));
  const overdue = call("list_cards", { overdue: true }, () => listCards(board, { overdue: true }, today));
  const blocked = call("list_cards", { blocked: true }, () => listCards(board, { blocked: true }, today));
  const orphan = call("list_cards", { noOwner: true }, () => listCards(board, { noOwner: true }, today));
  const soon = /week|monday|prep|brief|due/.test(g) ? call("list_cards", { dueWithinDays: 7 }, () => listCards(board, { dueWithinDays: 7 }, today)) : [];

  const actions: Finish["actions"] = [];
  for (const c of overdue.filter((c) => c.status === "open").slice(0, 2)) actions.push({ kind: "move", ref: c.ref, to: "in_progress", why: `It is ${-(c.daysLeft ?? 0)} days late and not started. Starting it shows the team it is moving.` });
  for (const c of orphan.slice(0, 2)) actions.push({ kind: "open", ref: c.ref, why: "No one owns this yet. Open it and name an owner." });
  for (const c of blocked.slice(0, 1)) actions.push({ kind: "open", ref: c.waitsOn ?? c.ref, why: `"${c.title}" is waiting on this card. Clearing it unblocks both.` });

  // A follow-up goal drafts one kind note per commitment (late or due soon), about the work; otherwise one check-in per owner of late work.
  const follow = /follow|nudge|chase|remind|check.?in|overdue|\blate\b/.test(g) ? call("follow_ups", {}, () => followUps(board, {}, today)) : [];
  let drafts: Finish["drafts"];
  if (follow.length) {
    drafts = follow.slice(0, 4).map((c) => ({
      to: c.owner!, about: [c.ref],
      text: `Hi ${c.owner!.split(" ")[0]}, a friendly check-in on "${c.title.replace(/[.\s]+$/, "")}". ${(c.daysLeft ?? 0) < 0 ? "The date on the board has passed" : (c.daysLeft ?? 0) === 0 ? "It is due today" : `It is due in ${c.daysLeft === 1 ? "1 day" : `${c.daysLeft} days`}`}. Is anything in the way, or would a new date help? Glad to help.`,
    }));
  } else {
    const owners = new Map<string, AgentCard[]>();
    for (const c of overdue) if (c.owner) owners.set(c.owner, [...(owners.get(c.owner) ?? []), c]);
    drafts = [...owners.entries()].slice(0, 3).map(([to, cs]) => ({
      to, about: cs.map(ref),
      text: `Hi ${to.split(" ")[0]}, quick check on ${cs.length === 1 ? `"${cs[0].title}"` : `${cs.length} cards: ${cs.map((c) => `"${c.title}"`).join(", ")}`}. The date has passed on the board. Is there anything blocking it, or a new date I should put in? Happy to help clear the way.`,
    }));
  }

  const open = projects.reduce((a, p) => a + p.total - p.done, 0);
  const parts = [
    `${open} open cards across ${projects.length} projects.`,
    overdue.length ? `${overdue.length} overdue, ${blocked.length} waiting on other work, ${orphan.length} with no owner.` : `Nothing is overdue.`,
    soon.length ? `${soon.length} due in the next 7 days.` : "",
    actions.length || drafts.length ? `I lined up ${actions.length === 1 ? "1 step" : `${actions.length} steps`} and ${drafts.length === 1 ? "1 check-in draft" : `${drafts.length} check-in drafts`} for your yes.` : "The board looks clear.",
  ];
  return { steps, finish: { summary: parts.filter(Boolean).join(" "), actions, drafts } };
}
