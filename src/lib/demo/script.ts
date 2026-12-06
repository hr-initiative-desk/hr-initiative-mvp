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
 *  Noor is on the team but named in no meeting, so the demo shows a suggestion for work nobody took ("Write the fair interviewing checklist for interviewers"). */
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
      temp_id: "faq", title: "Finish the benefits FAQ", detail: "Waits on the payroll deduction procedure from Priya.",
      source_quote: "Dana will finish the benefits FAQ by Dec 16 once Priya updates the payroll deduction procedure.",
      hr_function: "TR", owner: { name: "Dana Reyes", status: "stated", evidence: "Dana will finish" },
      due: { date: "2026-12-16", raw: "by Dec 16", status: "stated" }, sensitivity: standard,
      rasci: rasci({ responsible: "Dana Reyes", approve: "Sam Okafor", consult: ["Priya Shah"], inform: ["Jordan Kim"], basis: "inferred" }),
    },
    {
      temp_id: "deductions", title: "Update the payroll deduction procedure", detail: "Dana needs it for the benefits FAQ.",
      source_quote: "Priya will update the payroll deduction procedure by Dec 4.",
      hr_function: "PY", owner: { name: "Priya Shah", status: "stated", evidence: "Priya will update" },
      due: { date: "2026-12-04", raw: "by Dec 4", status: "stated" }, sensitivity: standard,
      rasci: rasci({ responsible: "Priya Shah", inform: ["Dana Reyes"], basis: "stated" }),
    },
    {
      temp_id: "laptops", title: "Write the equipment checklist for the four January starts", detail: "No one was named in the meeting, so the owner stays blank.",
      source_quote: "Jordan: four January starts. The equipment checklist for them needs to be written by Dec 15.",
      hr_function: "ON", owner: { name: null, status: "missing", evidence: null },
      due: { date: "2026-12-15", raw: "by Dec 15", status: "stated" }, sensitivity: standard,
      rasci: rasci({ consult: ["Jordan Kim"], basis: "inferred" }),
    },
    {
      temp_id: "buddy", title: "Pick a new onboarding buddy for Marcus's team", detail: null,
      source_quote: "Marcus is on medical leave until mid January, so his team needs a different onboarding buddy. Jordan will pick one by Dec 11.",
      hr_function: "ON", owner: { name: "Jordan Kim", status: "stated", evidence: "Jordan will pick one" },
      due: { date: "2026-12-11", raw: "by Dec 11", status: "stated" },
      sensitivity: { level: "sealed", categories: ["individual_employee", "medical", "leave"], reason: "Mentions one employee's medical leave." },
      rasci: rasci({ responsible: "Jordan Kim", basis: "stated" }),
    },
    {
      temp_id: "reminder", title: "Write the dependent eligibility policy", detail: null,
      source_quote: "Sam will write the dependent eligibility policy for all employees by Dec 8.",
      hr_function: "TR", owner: { name: "Sam Okafor", status: "stated", evidence: "Sam will write" },
      due: { date: "2026-12-08", raw: "by Dec 8", status: "stated" }, sensitivity: standard,
      rasci: rasci({ responsible: "Sam Okafor", support: ["Dana Reyes"], basis: "inferred" }),
    },
    {
      temp_id: "cutover", title: "Write the payroll cutover test checklist", detail: "The notes name no owner. Pick one before approving.",
      source_quote: "The payroll cutover test is on Dec 18 and needs a written test checklist.",
      hr_function: "PY", owner: { name: null, status: "missing", evidence: null },
      due: { date: "2026-12-18", raw: "on Dec 18", status: "stated" }, sensitivity: standard,
      rasci: rasci({ consult: ["Priya Shah"], basis: "inferred" }),
    },
  ],
};

/** The kickoff notes as the demo desk shows them. Same meeting as SEED_MEETING (the eval fixture keeps that text as it is),
 *  with weekday words written as dates so they move with the load day (src/lib/demo/dates.ts). */
export const KICKOFF_NOTES = `Open enrollment kickoff, Dec 3
Attendees: Sam Okafor, Dana Reyes, Priya Shah, Jordan Kim

Dana will finish the benefits FAQ by Dec 16 once Priya updates the payroll deduction procedure.
Priya will update the payroll deduction procedure by Dec 4.
Jordan: four January starts. The equipment checklist for them needs to be written by Dec 15.
Marcus is on medical leave until mid January, so his team needs a different onboarding buddy. Jordan will pick one by Dec 11.
The payroll cutover test is on Dec 18 and needs a written test checklist.
Sam will write the dependent eligibility policy for all employees by Dec 8.`;

/** The board after loading: one card in each lane, a sealed card, and one proposal still waiting for a person. */
export const DEMO_PLAN: DemoStep[] = [
  { temp_id: "faq", to: "in_progress" },
  { temp_id: "deductions", to: "done" },
  { temp_id: "laptops", to: "open" },
  { temp_id: "buddy", to: "open" },
  { temp_id: "reminder", to: "open" },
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

// temp_ids are kept from the first demo (tests and saved desks name them), so some no longer match their titles: laptops is the
// equipment checklist, reminder the eligibility policy, post the interview SOP, accounts the access SOP, pipeline the retention
// policy, survey the candidate FAQ, training the interviewing checklist.
// Every date below is written for DEMO_ANCHOR (Dec 6, src/lib/demo/dates.ts) and moved to the day the demo is loaded.
// Kept light on purpose (Mo, Dec 6): four projects, two cards due within three days, nothing overdue, one proposal per project.

const HANDBOOK_NOTES = `Handbook refresh, Dec 1
Attendees: Sam Okafor, Maya Chen, Priya Shah

Maya finished the legal read of the remote work policy on Dec 1.
Priya will update the travel and expense section by Dec 18.
Sam will log one employee's accommodation request and route it to Maya by Dec 10.
We still need someone to write the handbook FAQ for employees.
Sam will collect signed acknowledgments of the new handbook from all employees by Dec 23.`;

const HIRING_NOTES = `Q1 hiring and onboarding, Dec 2
Attendees: Sam Okafor, Elena Park, Jordan Kim, Ravi Patel, Maya Chen

Elena will write the interview process SOP for the Q1 support roles by Dec 9.
Jordan will refresh the first week schedule for new starts by Dec 17.
Ravi will write the IT access request SOP for the January starts by Dec 21.
Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim, by Dec 14.
Jordan will write the new hire onboarding SOP by Dec 19, so every January start gets the same first month.
Maya will draft the confidentiality agreement for the contract recruiters by Dec 16, before they see any candidate files.`;

const CANDIDATE_NOTES = `Candidate experience check-in, Dec 4
Attendees: Sam Okafor, Elena Park, Jordan Kim

Elena will write the candidate data retention policy for the careers page by Dec 15.
Jordan will write the candidate experience FAQ for candidates who finished interviews by Dec 18.
A fair interviewing checklist for interviewers should be written by Dec 22. Nobody took it yet.`;

/** Goal dates a desk owner would set (R22), so the Project page shows suggested deadlines worked back from them. */
export const DEMO_GOALS = [{ project: "Handbook refresh", date: "2026-12-20" }, { project: "Q1 hiring and onboarding", date: "2026-12-23" }];

/** Every demo meeting, first one first. Everything here is fictional. */
export const DEMO_MEETINGS: DemoMeeting[] = [
  { key: DEMO_KEY, project: DEMO_PROJECT, title: SEED_MEETING.title, meetingDate: SEED_MEETING.meetingDate, notes: KICKOFF_NOTES, extraction: DEMO_EXTRACTION, plan: DEMO_PLAN },
  {
    key: "hrid-demo-v2-handbook", project: "Handbook refresh", title: "Handbook refresh", meetingDate: "2026-12-01", notes: HANDBOOK_NOTES,
    extraction: reading("Handbook refresh", "Dec 1", [
      item({ temp_id: "legalread", title: "Finish the legal read of the remote work policy", source_quote: "Maya finished the legal read of the remote work policy on Dec 1.", hr_function: "OPS", owner: owner("Maya Chen", "Maya finished"), due: due("2026-12-01", "on Dec 1"), rasci: rasci({ responsible: "Maya Chen", approve: "Sam Okafor", basis: "inferred" }) }),
      item({ temp_id: "travel", title: "Update the travel and expense section", source_quote: "Priya will update the travel and expense section by Dec 18.", hr_function: "OPS", owner: owner("Priya Shah", "Priya will update"), due: due("2026-12-18", "by Dec 18"), rasci: rasci({ responsible: "Priya Shah", consult: ["Maya Chen"], basis: "inferred" }) }),
      item({ temp_id: "accommodation", title: "Log one employee's accommodation request for legal", source_quote: "Sam will log one employee's accommodation request and route it to Maya by Dec 10.", hr_function: "ER", owner: owner("Sam Okafor", "Sam will log"), due: due("2026-12-10", "by Dec 10"), sensitivity: { level: "sealed", categories: ["individual_employee", "medical"], reason: "About one employee's accommodation." }, rasci: rasci({ responsible: "Sam Okafor", consult: ["Maya Chen"], basis: "stated" }) }),
      item({ temp_id: "acks", title: "Collect signed acknowledgments of the new handbook", source_quote: "Sam will collect signed acknowledgments of the new handbook from all employees by Dec 23.", hr_function: "EX", owner: owner("Sam Okafor", "Sam will collect"), due: due("2026-12-23", "by Dec 23"), rasci: rasci({ responsible: "Sam Okafor", consult: ["Maya Chen"], basis: "inferred" }) }),
      item({ temp_id: "publish", title: "Write the handbook FAQ for employees", detail: "The notes give no owner and no date.", source_quote: "We still need someone to write the handbook FAQ for employees.", hr_function: "EX", owner: owner(null), due: due(null, null), rasci: rasci({ basis: "inferred" }) }),
    ]),
    plan: [{ temp_id: "legalread", to: "done" }, { temp_id: "travel", to: "open" }, { temp_id: "accommodation", to: "open" }, { temp_id: "acks", to: "open" }, { temp_id: "publish", to: "review" }],
    links: [["travel", "legalread"], ["acks", "travel"]],
  },
  {
    key: "hrid-demo-v2-hiring", project: "Q1 hiring and onboarding", title: "Q1 hiring and onboarding", meetingDate: "2026-12-02", notes: HIRING_NOTES,
    extraction: reading("Q1 hiring and onboarding", "Dec 2", [
      item({ temp_id: "post", title: "Write the interview process SOP for the Q1 support roles", source_quote: "Elena will write the interview process SOP for the Q1 support roles by Dec 9.", hr_function: "TA", owner: owner("Elena Park", "Elena will write"), due: due("2026-12-09", "by Dec 9"), rasci: rasci({ responsible: "Elena Park", inform: ["Sam Okafor"], basis: "inferred" }) }),
      item({ temp_id: "firstweek", title: "Refresh the first week schedule for new starts", source_quote: "Jordan will refresh the first week schedule for new starts by Dec 17.", hr_function: "ON", owner: owner("Jordan Kim", "Jordan will refresh"), due: due("2026-12-17", "by Dec 17"), rasci: rasci({ responsible: "Jordan Kim", consult: ["Elena Park"], basis: "inferred" }) }),
      item({ temp_id: "accounts", title: "Write the IT access request SOP", source_quote: "Ravi will write the IT access request SOP for the January starts by Dec 21.", hr_function: "ON", owner: owner("Ravi Patel", "Ravi will write"), due: due("2026-12-21", "by Dec 21"), rasci: rasci({ responsible: "Ravi Patel", inform: ["Jordan Kim"], basis: "inferred" }) }),
      item({ temp_id: "sop", title: "Write the new hire onboarding SOP", detail: "So every January start gets the same first month.", source_quote: "Jordan will write the new hire onboarding SOP by Dec 19, so every January start gets the same first month.", hr_function: "ON", owner: owner("Jordan Kim", "Jordan will write"), due: due("2026-12-19", "by Dec 19"), rasci: rasci({ responsible: "Jordan Kim", consult: ["Ravi Patel", "Elena Park"], basis: "inferred" }) }),
      item({ temp_id: "nda", title: "Draft the confidentiality agreement for the contract recruiters", detail: "Before they see any candidate files.", source_quote: "Maya will draft the confidentiality agreement for the contract recruiters by Dec 16, before they see any candidate files.", hr_function: "TA", owner: owner("Maya Chen", "Maya will draft"), due: due("2026-12-16", "by Dec 16"), rasci: rasci({ responsible: "Maya Chen", consult: ["Elena Park"], basis: "inferred" }) }),
      item({ temp_id: "offer", title: "Send the offer to Nina Alvarez", source_quote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim, by Dec 14.", hr_function: "TA", owner: owner("Elena Park", "Elena will send"), due: due("2026-12-14", "by Dec 14"), rasci: rasci({ responsible: "Elena Park", inform: ["Jordan Kim"], basis: "stated" }) }),
    ]),
    plan: [{ temp_id: "post", to: "in_progress" }, { temp_id: "firstweek", to: "open" }, { temp_id: "accounts", to: "open" }, { temp_id: "sop", to: "in_progress" }, { temp_id: "nda", to: "open" }, { temp_id: "offer", to: "review" }],
  },
  {
    key: "hrid-demo-v3-candidates", project: "Candidate experience", title: "Candidate experience check-in", meetingDate: "2026-12-04", notes: CANDIDATE_NOTES,
    extraction: reading("Candidate experience check-in", "Dec 4", [
      item({ temp_id: "pipeline", title: "Write the candidate data retention policy", detail: "For the careers page.", source_quote: "Elena will write the candidate data retention policy for the careers page by Dec 15.", hr_function: "TA", owner: owner("Elena Park", "Elena will write"), due: due("2026-12-15", "by Dec 15"), rasci: rasci({ responsible: "Elena Park", inform: ["Sam Okafor"], basis: "inferred" }) }),
      item({ temp_id: "survey", title: "Write the candidate experience FAQ", source_quote: "Jordan will write the candidate experience FAQ for candidates who finished interviews by Dec 18.", hr_function: "TA", owner: owner("Jordan Kim", "Jordan will write"), due: due("2026-12-18", "by Dec 18"), rasci: rasci({ responsible: "Jordan Kim", consult: ["Elena Park"], basis: "inferred" }) }),
      item({ temp_id: "training", title: "Write the fair interviewing checklist for interviewers", detail: "No one took this in the meeting.", source_quote: "A fair interviewing checklist for interviewers should be written by Dec 22. Nobody took it yet.", hr_function: "PD", owner: owner(null), due: due("2026-12-22", "by Dec 22"), rasci: rasci({ consult: ["Elena Park"], basis: "inferred" }) }),
    ]),
    plan: [{ temp_id: "pipeline", to: "in_progress" }, { temp_id: "survey", to: "open" }, { temp_id: "training", to: "review" }],
  },
];
