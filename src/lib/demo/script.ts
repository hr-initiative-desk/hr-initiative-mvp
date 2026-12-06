// The demo desk: a cached reading of the open enrollment kickoff (PLAN.md section 8, "seeded meeting uses a cached result").
// Every person and fact here is fictional. The reading still goes through the real post-pass (grounding and sensitivity net)
// and the real Repo methods, so the demo obeys the same rules as live data: cards reach the board only as the AI help level and heat map allow,
// and the sealed item stays sealed.
import { SEED_MEETING } from "@/lib/data/seed";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";
import type { ItemStatus, Profile } from "@/lib/data/types";

/** Fictional people named in the demo notes. Nothing in the app scores or ranks them. */
export const DEMO_PEOPLE = [
  { name: "Sam Okafor", role: "HR lead" },
  { name: "Dana Reyes", role: "Benefits partner" },
  { name: "Priya Shah", role: "Payroll specialist" },
  { name: "Jordan Kim", role: "Onboarding coordinator" },
  { name: "Elena Park", role: "Recruiter" },
  { name: "Ravi Patel", role: "IT partner" },
  { name: "Maya Chen", role: "Employment counsel" },
] as const;

/** The demo desk's people profiles (R19): title, the areas each person owns, and a start date. All fictional.
 *  Noor is on the team but named in no meeting, so the demo shows a suggestion for work nobody took ("Book manager training"). */
export const DEMO_PROFILES: Profile[] = [
  { name: "Sam Okafor", title: "Head of People", areas: ["ER", "OPS"], startDate: "2019-03-04" },
  { name: "Dana Reyes", title: "Benefits partner", areas: ["TR"], startDate: "2021-08-16" },
  { name: "Priya Shah", title: "Payroll specialist", areas: ["PY"], startDate: "2022-01-10" },
  { name: "Jordan Kim", title: "Onboarding coordinator", areas: ["ON"], startDate: "2023-06-05" },
  { name: "Elena Park", title: "Recruiter", areas: ["TA"], startDate: "2024-02-12" },
  { name: "Ravi Patel", title: "IT partner", areas: ["OFF"], startDate: "2020-11-02" },
  { name: "Maya Chen", title: "Employment counsel", areas: ["ER"], startDate: "2018-05-21" },
  { name: "Noor Haddad", title: "Learning and culture lead", areas: ["PD", "EX"], startDate: "2022-09-12" },
];

/** The first project. Its meeting keeps the original key, so desks loaded before projects existed only gain the new meetings. */
export const DEMO_PROJECT = "Open enrollment 2027";

/** Idempotency key for the demo meeting (R11): loading twice reuses the first meeting. */
export const DEMO_KEY = "hrid-demo-v1";

const rasci = (r: Partial<ItemT["rasci"]>): ItemT["rasci"] => ({ responsible: null, approve: null, consult: [], support: [], inform: [], basis: "inferred", ...r });
const standard = { level: "standard" as const, categories: [], reason: "Team logistics, no personal details." };

/** What happens to each proposal after loading: approved and moved to a lane, or left waiting for review. */
export type DemoStep = { temp_id: string; to: ItemStatus | "review" };

export const DEMO_EXTRACTION: ExtractionT = {
  schema_version: "1",
  meeting: { title: SEED_MEETING.title, date_stated: "Dec 3" },
  warnings: [],
  items: [
    {
      temp_id: "faq", title: "Finish the benefits FAQ", detail: "Waits on the payroll deduction table from Priya.",
      source_quote: "Dana will finish the benefits FAQ by Dec 12 once Priya sends the payroll deduction table.",
      hr_function: "TR", owner: { name: "Dana Reyes", status: "stated", evidence: "Dana will finish" },
      due: { date: "2026-12-12", raw: "by Dec 12", status: "stated" }, sensitivity: standard,
      rasci: rasci({ responsible: "Dana Reyes", approve: "Sam Okafor", consult: ["Priya Shah"], inform: ["Jordan Kim"], basis: "inferred" }),
    },
    {
      temp_id: "deductions", title: "Send the payroll deduction table", detail: "Dana needs it for the benefits FAQ.",
      source_quote: "Priya will send the deduction table on Monday.",
      hr_function: "PY", owner: { name: "Priya Shah", status: "stated", evidence: "Priya will send" },
      due: { date: "2026-12-07", raw: "on Monday", status: "relative_resolved" }, sensitivity: standard,
      rasci: rasci({ responsible: "Priya Shah", inform: ["Dana Reyes"], basis: "stated" }),
    },
    {
      temp_id: "laptops", title: "Order laptops for the four January starts", detail: "No one was named in the meeting, so the owner stays blank.",
      source_quote: "Jordan: four January starts. Laptops need to be ordered by Dec 15.",
      hr_function: "ON", owner: { name: null, status: "missing", evidence: null },
      due: { date: "2026-12-15", raw: "by Dec 15", status: "stated" }, sensitivity: standard,
      rasci: rasci({ consult: ["Jordan Kim"], basis: "inferred" }),
    },
    {
      temp_id: "buddy", title: "Pick a new onboarding buddy for Marcus's team", detail: null,
      source_quote: "Marcus is on medical leave until mid January, so his team needs a different onboarding buddy. Jordan will pick one by Friday.",
      hr_function: "ON", owner: { name: "Jordan Kim", status: "stated", evidence: "Jordan will pick one" },
      due: { date: "2026-12-04", raw: "by Friday", status: "relative_resolved" },
      sensitivity: { level: "sealed", categories: ["individual_employee", "medical", "leave"], reason: "Mentions one employee's medical leave." },
      rasci: rasci({ responsible: "Jordan Kim", basis: "stated" }),
    },
    {
      temp_id: "reminder", title: "Send the enrollment reminder to all managers", detail: null,
      source_quote: "Sam will send the enrollment reminder email to all managers by Dec 9.",
      hr_function: "TR", owner: { name: "Sam Okafor", status: "stated", evidence: "Sam will send" },
      due: { date: "2026-12-09", raw: "by Dec 9", status: "stated" }, sensitivity: standard,
      rasci: rasci({ responsible: "Sam Okafor", support: ["Dana Reyes"], basis: "inferred" }),
    },
    {
      temp_id: "cutover", title: "Find someone from IT for the payroll cutover test", detail: "The notes name no owner. Pick one before approving.",
      source_quote: "The payroll cutover test is on Dec 18 and needs someone from IT.",
      hr_function: "PY", owner: { name: null, status: "missing", evidence: null },
      due: { date: "2026-12-18", raw: "on Dec 18", status: "stated" }, sensitivity: standard,
      rasci: rasci({ consult: ["Priya Shah"], basis: "inferred" }),
    },
  ],
};

/** The board after loading: one card in each lane, a sealed card, and two proposals still waiting for a person. */
export const DEMO_PLAN: DemoStep[] = [
  { temp_id: "faq", to: "in_progress" },
  { temp_id: "deductions", to: "done" },
  { temp_id: "laptops", to: "open" },
  { temp_id: "buddy", to: "open" },
  { temp_id: "reminder", to: "review" },
  { temp_id: "cutover", to: "review" },
];

/** One demo meeting: a project, its notes, the cached reading of those notes, and where each proposal lands. */
export type DemoMeeting = { key: string; project: string; title: string; meetingDate: string; notes: string; extraction: ExtractionT; plan: DemoStep[]; links?: [from: string, waitsOn: string][] };

const item = (o: Omit<ItemT, "sensitivity" | "detail"> & { detail?: string | null; sensitivity?: ItemT["sensitivity"] }): ItemT =>
  ({ detail: null, sensitivity: standard, ...o });
const owner = (name: string | null, evidence: string | null = null): ItemT["owner"] =>
  name ? { name, status: "stated", evidence } : { name: null, status: "missing", evidence: null };
const due = (date: string | null, raw: string | null): ItemT["due"] =>
  date && raw ? { date, raw, status: "stated" } : { date: null, raw: null, status: "missing" };
const reading = (title: string, date: string, items: ItemT[]): ExtractionT => ({ schema_version: "1", meeting: { title, date_stated: date }, warnings: [], items });

const REVIEWS_NOTES = `Year-end reviews planning, Dec 1
Attendees: Sam Okafor, Dana Reyes, Jordan Kim

Sam will publish the year-end review timeline to all managers by Dec 8.
Dana will refresh the self-review form by Dec 11, with Jordan checking it reads well on a phone.
Manager training on writing fair reviews should be booked by Dec 16. Nobody took it yet.
Jordan will set up the review reminders in the HRIS by Dec 14.`;

const HANDBOOK_NOTES = `Handbook refresh, Nov 30
Attendees: Sam Okafor, Maya Chen, Priya Shah

Maya will finish the legal read of the remote work policy by Dec 2.
Priya will update the travel and expense section by Dec 18.
Sam will log one employee's accommodation request and route it to Maya by Dec 7.
We still need a date to publish the new handbook to everyone.`;

const RFP_NOTES = `Benefits vendor RFP, Nov 24
Attendees: Sam Okafor, Dana Reyes, Ravi Patel

Dana sent the RFP to four vendors on Nov 24.
Ravi will check each vendor's data security answers by Dec 10.
Dana will build the side by side cost comparison by Dec 15, with Ravi as support.`;

const HIRING_NOTES = `Q1 hiring and onboarding, Dec 2
Attendees: Sam Okafor, Elena Park, Jordan Kim, Ravi Patel

Elena will post the three Q1 support roles by Dec 9.
Jordan will refresh the first week schedule for new starts by Dec 17.
Ravi will set up accounts for the January starts by Dec 21.
Elena will book interview panels for the support roles by Dec 22, with Sam approving the panel list.
Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim, by Dec 11.`;

/** Every demo meeting, first one first. Everything here is fictional. */
/** Goal dates a desk owner would set (R22), so the Project page shows suggested deadlines worked back from them. */
export const DEMO_GOALS = [{ project: "Year-end reviews", date: "2026-12-12" }, { project: "Handbook refresh", date: "2026-12-16" }];

export const DEMO_MEETINGS: DemoMeeting[] = [
  { key: DEMO_KEY, project: DEMO_PROJECT, title: SEED_MEETING.title, meetingDate: SEED_MEETING.meetingDate, notes: SEED_MEETING.notes, extraction: DEMO_EXTRACTION, plan: DEMO_PLAN },
  {
    key: "hrid-demo-v2-reviews", project: "Year-end reviews", title: "Year-end reviews planning", meetingDate: "2026-12-01", notes: REVIEWS_NOTES,
    extraction: reading("Year-end reviews planning", "Dec 1", [
      item({ temp_id: "timeline", title: "Publish the year-end review timeline to managers", source_quote: "Sam will publish the year-end review timeline to all managers by Dec 8.", hr_function: "PD", owner: owner("Sam Okafor", "Sam will publish"), due: due("2026-12-08", "by Dec 8"), rasci: rasci({ responsible: "Sam Okafor", inform: ["Dana Reyes", "Jordan Kim"], basis: "stated" }) }),
      item({ temp_id: "selfform", title: "Refresh the self-review form", source_quote: "Dana will refresh the self-review form by Dec 11, with Jordan checking it reads well on a phone.", hr_function: "PD", owner: owner("Dana Reyes", "Dana will refresh"), due: due("2026-12-11", "by Dec 11"), rasci: rasci({ responsible: "Dana Reyes", support: ["Jordan Kim"], approve: "Sam Okafor", basis: "stated" }) }),
      item({ temp_id: "training", title: "Book manager training on writing fair reviews", detail: "No one took this in the meeting.", source_quote: "Manager training on writing fair reviews should be booked by Dec 16. Nobody took it yet.", hr_function: "PD", owner: owner(null), due: due("2026-12-16", "by Dec 16"), rasci: rasci({ consult: ["Dana Reyes"], basis: "inferred" }) }),
      item({ temp_id: "reminders", title: "Set up review reminders in the HRIS", source_quote: "Jordan will set up the review reminders in the HRIS by Dec 14.", hr_function: "OPS", owner: owner("Jordan Kim", "Jordan will set up"), due: due("2026-12-14", "by Dec 14"), rasci: rasci({ responsible: "Jordan Kim", basis: "stated" }) }),
    ]),
    plan: [{ temp_id: "timeline", to: "in_progress" }, { temp_id: "selfform", to: "open" }, { temp_id: "training", to: "review" }, { temp_id: "reminders", to: "open" }],
    links: [["reminders", "timeline"]],
  },
  {
    key: "hrid-demo-v2-handbook", project: "Handbook refresh", title: "Handbook refresh", meetingDate: "2026-11-30", notes: HANDBOOK_NOTES,
    extraction: reading("Handbook refresh", "Nov 30", [
      item({ temp_id: "legalread", title: "Finish the legal read of the remote work policy", source_quote: "Maya will finish the legal read of the remote work policy by Dec 2.", hr_function: "OPS", owner: owner("Maya Chen", "Maya will finish"), due: due("2026-12-02", "by Dec 2"), rasci: rasci({ responsible: "Maya Chen", approve: "Sam Okafor", basis: "inferred" }) }),
      item({ temp_id: "travel", title: "Update the travel and expense section", source_quote: "Priya will update the travel and expense section by Dec 18.", hr_function: "OPS", owner: owner("Priya Shah", "Priya will update"), due: due("2026-12-18", "by Dec 18"), rasci: rasci({ responsible: "Priya Shah", consult: ["Maya Chen"], basis: "inferred" }) }),
      item({ temp_id: "accommodation", title: "Log one employee's accommodation request for legal", source_quote: "Sam will log one employee's accommodation request and route it to Maya by Dec 7.", hr_function: "ER", owner: owner("Sam Okafor", "Sam will log"), due: due("2026-12-07", "by Dec 7"), sensitivity: { level: "sealed", categories: ["individual_employee", "medical"], reason: "About one employee's accommodation." }, rasci: rasci({ responsible: "Sam Okafor", consult: ["Maya Chen"], basis: "stated" }) }),
      item({ temp_id: "publish", title: "Set a date to publish the new handbook", detail: "The notes give no owner and no date.", source_quote: "We still need a date to publish the new handbook to everyone.", hr_function: "EX", owner: owner(null), due: due(null, null), rasci: rasci({ basis: "inferred" }) }),
    ]),
    plan: [{ temp_id: "legalread", to: "open" }, { temp_id: "travel", to: "open" }, { temp_id: "accommodation", to: "open" }, { temp_id: "publish", to: "review" }],
    links: [["travel", "legalread"]],
  },
  {
    key: "hrid-demo-v2-rfp", project: "Benefits vendor RFP", title: "Benefits vendor RFP check-in", meetingDate: "2026-11-24", notes: RFP_NOTES,
    extraction: reading("Benefits vendor RFP check-in", "Nov 24", [
      item({ temp_id: "sent", title: "Send the RFP to four vendors", source_quote: "Dana sent the RFP to four vendors on Nov 24.", hr_function: "TR", owner: owner("Dana Reyes", "Dana sent"), due: due("2026-11-24", "on Nov 24"), rasci: rasci({ responsible: "Dana Reyes", basis: "stated" }) }),
      item({ temp_id: "security", title: "Check each vendor's data security answers", source_quote: "Ravi will check each vendor's data security answers by Dec 10.", hr_function: "OPS", owner: owner("Ravi Patel", "Ravi will check"), due: due("2026-12-10", "by Dec 10"), rasci: rasci({ responsible: "Ravi Patel", inform: ["Dana Reyes"], basis: "inferred" }) }),
      item({ temp_id: "compare", title: "Build the side by side cost comparison", source_quote: "Dana will build the side by side cost comparison by Dec 15, with Ravi as support.", hr_function: "TR", owner: owner("Dana Reyes", "Dana will build"), due: due("2026-12-15", "by Dec 15"), rasci: rasci({ responsible: "Dana Reyes", support: ["Ravi Patel"], approve: "Sam Okafor", basis: "stated" }) }),
    ]),
    plan: [{ temp_id: "sent", to: "done" }, { temp_id: "security", to: "in_progress" }, { temp_id: "compare", to: "review" }],
  },
  {
    key: "hrid-demo-v2-hiring", project: "Q1 hiring and onboarding", title: "Q1 hiring and onboarding", meetingDate: "2026-12-02", notes: HIRING_NOTES,
    extraction: reading("Q1 hiring and onboarding", "Dec 2", [
      item({ temp_id: "post", title: "Post the three Q1 support roles", source_quote: "Elena will post the three Q1 support roles by Dec 9.", hr_function: "TA", owner: owner("Elena Park", "Elena will post"), due: due("2026-12-09", "by Dec 9"), rasci: rasci({ responsible: "Elena Park", inform: ["Sam Okafor"], basis: "inferred" }) }),
      item({ temp_id: "firstweek", title: "Refresh the first week schedule for new starts", source_quote: "Jordan will refresh the first week schedule for new starts by Dec 17.", hr_function: "ON", owner: owner("Jordan Kim", "Jordan will refresh"), due: due("2026-12-17", "by Dec 17"), rasci: rasci({ responsible: "Jordan Kim", consult: ["Elena Park"], basis: "inferred" }) }),
      item({ temp_id: "accounts", title: "Set up accounts for the January starts", source_quote: "Ravi will set up accounts for the January starts by Dec 21.", hr_function: "ON", owner: owner("Ravi Patel", "Ravi will set up"), due: due("2026-12-21", "by Dec 21"), rasci: rasci({ responsible: "Ravi Patel", inform: ["Jordan Kim"], basis: "inferred" }) }),
      item({ temp_id: "panels", title: "Book interview panels for the support roles", source_quote: "Elena will book interview panels for the support roles by Dec 22, with Sam approving the panel list.", hr_function: "TA", owner: owner("Elena Park", "Elena will book"), due: due("2026-12-22", "by Dec 22"), rasci: rasci({ responsible: "Elena Park", approve: "Sam Okafor", basis: "stated" }) }),
      item({ temp_id: "offer", title: "Send the offer to Nina Alvarez", source_quote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim, by Dec 11.", hr_function: "TA", owner: owner("Elena Park", "Elena will send"), due: due("2026-12-11", "by Dec 11"), rasci: rasci({ responsible: "Elena Park", inform: ["Jordan Kim"], basis: "stated" }) }),
    ]),
    plan: [{ temp_id: "post", to: "in_progress" }, { temp_id: "firstweek", to: "open" }, { temp_id: "accounts", to: "open" }, { temp_id: "panels", to: "review" }, { temp_id: "offer", to: "open" }],
  },
];
