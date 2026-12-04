// The demo desk: a cached reading of the open enrollment kickoff (PLAN.md section 8, "seeded meeting uses a cached result").
// Every person and fact here is fictional. The reading still goes through the real post-pass (grounding and sensitivity net)
// and the real Repo methods, so the demo obeys the same rules as live data: nothing reaches the board without an approval,
// and the sealed item stays sealed.
import { SEED_MEETING } from "@/lib/data/seed";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";
import type { ItemStatus } from "@/lib/data/types";

/** Fictional people named in the demo notes. Nothing in the app scores or ranks them. */
export const DEMO_PEOPLE = [
  { name: "Sam Okafor", role: "HR lead" },
  { name: "Dana Reyes", role: "Benefits partner" },
  { name: "Priya Shah", role: "Payroll specialist" },
  { name: "Jordan Kim", role: "Onboarding coordinator" },
] as const;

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
