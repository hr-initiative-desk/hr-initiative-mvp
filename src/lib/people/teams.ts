// Teams as a fallback owner (R26). Notes often hand a job to a group ("Payroll will send the codes"). The desk keeps the team as
// the owner, then suggests who on that team could take it. A team is the owner only until a person is picked, and the suggestion
// is a proposal: nobody is assigned until a person presses Use and approves the card.
//
// Red line: who is suggested comes from the team lead flag a desk owner sets, never from the AI guessing seniority, and never from
// workload, tenure, speed or anything a person did. When several people fit equally, the desk lists them and picks no one.
import type { Profile } from "./profiles";

/** Team words a card can be owned by, and the label shown. Tools, apps, "everyone" and "we" are never teams. */
const TEAMS: Record<string, string> = {
  hr: "HR", "hr team": "HR", "people team": "People Ops", "people ops": "People Ops", payroll: "Payroll", legal: "Legal", finance: "Finance",
  it: "IT", ops: "Operations", operations: "Operations", engineering: "Engineering", product: "Product", design: "Design", marketing: "Marketing",
  sales: "Sales", recruiting: "Recruiting", talent: "Talent", benefits: "Benefits", leadership: "Leadership", management: "Management",
};
/** Areas (built-in codes) whose owners belong to a team even when their title does not say so. */
const TEAM_AREAS: Record<string, readonly string[]> = { Payroll: ["PY"], Recruiting: ["TA"], Talent: ["TA"], Benefits: ["TR"] };

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const strip = (s: string) => norm(s).replace(/^(?:the|our|a)\s+/, "").replace(/\s+team$/, (m) => (norm(s).replace(/^(?:the|our|a)\s+/, "") === `hr${m}` ? m : ""));

/** The team label for an owner string ("the payroll team" gives "Payroll"), or null when it is not a team. */
export function teamOf(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = strip(name);
  if (n === "it" && !/\bIT\b/.test(name)) return null; // the pronoun "It needs to be updated" is not the IT team
  return TEAMS[n] ?? TEAMS[n.replace(/\s+team$/, "")] ?? null;
}

export type TeamRoute =
  | { kind: "lead"; team: string; name: string }
  | { kind: "member"; team: string; name: string }
  | { kind: "any"; team: string; names: string[] }
  | { kind: "none"; team: string };

/** People on a team: those whose title names it, or who own an area the team maps to. */
export function teamMembers(team: string, profiles: readonly Profile[]): Profile[] {
  const word = new RegExp(`(?:^|[^\\p{L}\\p{N}])${norm(team).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
  const codes = TEAM_AREAS[team] ?? [];
  return profiles.filter((p) => (p.title && word.test(norm(p.title))) || p.areas.some((a) => codes.includes(a.toUpperCase()) || norm(a) === norm(team)));
}

/** Who on a team could take a card the notes gave to it. The lead if exactly one is flagged, else the only member, else everyone listed. */
export function routeTeam(team: string, profiles: readonly Profile[]): TeamRoute {
  const members = teamMembers(team, profiles);
  if (!members.length) return { kind: "none", team };
  const leads = members.filter((p) => p.lead);
  if (leads.length === 1) return { kind: "lead", team, name: leads[0].name };
  if (members.length === 1) return { kind: "member", team, name: members[0].name };
  return { kind: "any", team, names: members.map((p) => p.name).sort((a, b) => a.localeCompare(b)) };
}
