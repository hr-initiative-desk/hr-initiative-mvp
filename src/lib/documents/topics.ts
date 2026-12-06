// Topic packs: sections written once, by people, for one subject, that replace a template's generic sections when the card is
// about that subject. "Update the travel and expense section" gets a policy with real travel rules; "Refresh the first week schedule
// for new starts" gets an onboarding checklist with real items. Picked by plain words on the card, so the same card always gets
// the same pack. Fixed text, never written by a model; the person reads it, edits the .docx, and approves.
// Defaults (30 days, 24 hours) are common practice, written as a starting point: the person changes them before approving.
import type { Block, DocType } from "./templates";

/** match is read in the title; strong, a narrower word, is all the notes may use, so a passing mention never swaps the body. */
export type Topic = { key: string; name: string; docs: DocType[]; match: RegExp; strong: RegExp; vars?: Record<string, string>; slots: Record<string, Block[]> };

const TRAVEL: Topic = {
  key: "travel", name: "Travel and expenses", docs: ["policy"],
  match: /\b(travel|expenses?|per diem|reimburs\w*|corporate cards?)\b/i,
  strong: /\b(travel (and|&) expenses?|travel polic(y|ies)|expense polic(y|ies))\b/i,
  vars: { subject: "business travel and the expenses it creates" },
  slots: {
    terms: [{ kind: "ul", items: [
      "Business travel: a trip taken because the work needs it, approved before it is booked.",
      "Reimbursable expense: a reasonable cost an employee pays for the work, that this policy covers, backed by a receipt.",
      "Receipt: an itemized record from the seller showing what was bought, the date and the amount paid.",
      "Company card: a payment card issued by the company for business costs only.",
    ] }],
    rules: [
      { kind: "p", lead: "Approval before travel", text: "Business travel needs the manager's approval before anything is booked. The request says where, when, why, and the expected cost. Travel that crosses a border, or costs more than the team's usual budget for a trip, also needs the approver named in this policy." },
      { kind: "p", lead: "Booking", text: "Book the most economical option that fits the purpose of the trip: economy class for flights, standard rooms, and the company's booking tool or preferred suppliers where they exist. Book early where the price is better and the plan is settled." },
      { kind: "p", lead: "What is covered", text: "Reasonable costs the trip needs, including:" },
      { kind: "ul", items: [
        "Transport to and from the destination, and between the airport or station and the place of work.",
        "Lodging for the nights the work requires.",
        "Meals while away overnight, within the daily amount finance publishes for the destination.",
        "Registration fees for an approved event, and business calls or internet access needed for the work.",
        "Mileage for a personal car used on business, at the published rate, instead of fuel receipts.",
      ] },
      { kind: "p", lead: "What is not covered", text: "Personal choices are not business costs. This policy does not cover:" },
      { kind: "ul", items: [
        "Upgrades, extra nights or side trips taken for personal reasons.",
        "Costs for family members or guests.",
        "Fines, parking or traffic tickets, and lost or stolen personal property.",
        "Entertainment, minibar items and personal grooming.",
      ] },
      { kind: "p", lead: "Receipts and claims", text: "Submit each claim within 30 days of the cost, with an itemized receipt for every item. A missing receipt is replaced by a short signed note saying what was bought, when and why, approved by the manager. Claims are paid on the next regular payroll or payment run after approval." },
      { kind: "p", lead: "Company cards", text: "A company card is for business costs only. Each charge is matched to a receipt in the expense system within 30 days. A personal charge made by mistake is reported at once and paid back." },
      { kind: "p", lead: "Safety", text: "Safety comes before savings. Nobody is asked to drive while tired, travel somewhere the company has advised against, or stay somewhere they do not feel safe. Change the plan and tell the manager; the extra cost is covered." },
    ],
    related: [{ kind: "ul", items: ["Expense claim procedure (SOP)", "Company card agreement", "Code of conduct", "The acknowledgment form for this policy"] }],
  },
};

const REMOTE: Topic = {
  key: "remote", name: "Remote and hybrid work", docs: ["policy"],
  match: /\b(remote|hybrid|work from home|wfh|telework\w*)\b/i,
  strong: /\b(remote work|hybrid work|work from home)\b/i,
  vars: { subject: "remote and hybrid work" },
  slots: {
    terms: [{ kind: "ul", items: [
      "Remote work: doing the job from a place other than a company office, on a regular or occasional basis.",
      "Hybrid schedule: an agreed pattern of office days and remote days.",
      "Core hours: the hours in each working day when everyone on a team is reachable.",
    ] }],
    rules: [
      { kind: "p", lead: "Eligibility", text: "Remote and hybrid work is open to roles whose work can be done well away from an office. The manager decides which roles qualify, using the same test for everyone, and writes down the reason when a role does not." },
      { kind: "p", lead: "Asking for it", text: "Ask the manager in writing, with the pattern you would like. The manager answers within ten working days. An agreed arrangement is written down, with a review date." },
      { kind: "p", lead: "Hours and availability", text: "Remote days are working days. Keep to the team's core hours, keep your calendar current, and answer messages in the same time you would in the office." },
      { kind: "p", lead: "Workspace", text: "Work from a space that is safe, quiet enough for calls, and private enough that others cannot see or hear confidential work." },
      { kind: "p", lead: "Equipment", text: "The company provides the equipment the role needs. It stays company property, is used for work, and comes back when the arrangement or employment ends." },
      { kind: "p", lead: "Information security", text: "Use company devices and approved tools only, lock the screen when you step away, and never use public networks without the company's secure connection." },
      { kind: "p", lead: "Changing or ending it", text: "Either side can ask to change the arrangement. The company gives reasonable notice, normally four weeks, before ending one, unless the needs of the business or a breach of this policy require sooner." },
    ],
    related: [{ kind: "ul", items: ["Information security policy", "Equipment request form", "Remote work agreement", "The acknowledgment form for this policy"] }],
  },
};

const ONBOARDING_STEPS: string[][] = [
  ["1", "Confirm the start: check the signed offer, start date, manager and location, and open the onboarding record.", "Coordinator", "The day the offer is signed"],
  ["2", "Send the welcome note: where to go, what to bring, first day timing and who to ask.", "Coordinator", "10 working days before"],
  ["3", "Request accounts and equipment for the role's standard profile.", "Coordinator, then IT", "10 working days before"],
  ["4", "Send the new hire forms through the HR system and say which documents to bring on day one.", "Coordinator", "5 working days before"],
  ["5", "Plan the first week: meetings, training, the first real task and time with the team.", "Manager with coordinator", "5 working days before"],
  ["6", "Pick a buddy for the first 30 days and brief them.", "Manager", "5 working days before"],
  ["7", "Check readiness: accounts work, the laptop is set up, the desk or delivery is confirmed, the schedule is shared.", "Coordinator and IT", "2 working days before"],
  ["8", "Welcome on day one: greeting, set up, a walk through the tools, the handbook to acknowledge, lunch with the team.", "Manager and buddy", "Day 1"],
  ["9", "Verify the right to work documents within the time the law requires.", "Coordinator", "By the legal deadline"],
  ["10", "First week check-in: what is working, what is missing.", "Coordinator", "Day 5"],
  ["11", "30 day check-in: goals, questions, and feedback on onboarding.", "Manager", "Day 30"],
  ["12", "Close the record and note anything this procedure should change.", "Coordinator", "Day 30"],
];

const ONBOARDING: Topic = {
  key: "onboarding", name: "Onboarding new starts", docs: ["sop", "checklist"],
  match: /\b(onboard\w*|new hires?|new starts?|first (day|week)|january starts|pre[- ]?boarding|orientation)\b/i,
  strong: /\bonboard\w*/i,
  vars: { subject: "onboarding for new starts", scope: "every new start, from a signed offer to the 30 day check-in" },
  slots: {
    roles: [{ kind: "grid", head: ["Role", "Responsible for"], rows: [
      ["Recruiter", "Hands over the signed offer with the start date, role and manager."],
      ["Onboarding coordinator ({{owner}})", "Runs this procedure from start to finish and keeps the onboarding record."],
      ["IT partner", "Sets up accounts and equipment before day one."],
      ["Manager", "Plans the first week, picks the buddy, and holds the 30 day check-in."],
      ["Buddy", "Is the friendly first stop for everyday questions in the first 30 days."],
    ] }],
    inputs: [{ kind: "ul", items: ["The signed offer letter and start date", "The role's standard equipment and access profile", "The first week schedule template", "The welcome note template", "The handbook and the policies new starts acknowledge"] }],
    steps: [{ kind: "grid", head: ["Step", "What to do", "Who", "When"], rows: ONBOARDING_STEPS }],
    checks: [{ kind: "checks", items: [
      "Accounts and equipment worked on the first morning",
      "The first week schedule was shared before day one",
      "Right to work documents were verified on time",
      "Handbook and policy acknowledgments are signed and filed",
      "The new start has had both check-ins",
    ] }],
    issues: [{ kind: "grid", head: ["If", "Then"], rows: [
      ["Accounts or equipment are not ready for day one", "Tell the manager and IT at once, lend a spare device, and plan day one around what works."],
      ["The start date moves", "Update the onboarding record, IT and the manager the same day, and resend the welcome note."],
      ["The new start does not arrive on day one", "The manager calls them; the coordinator holds the accounts and tells the recruiter."],
      ["Documents are missing", "Tell the new start what is needed and by when, and follow the time the law allows."],
    ] }],
    related: [{ kind: "ul", items: ["Offer letter", "Onboarding checklist", "Equipment request form", "Employee handbook acknowledgment"] }],
    phases: [
      { kind: "h", text: "Before the first day" },
      { kind: "checks", items: ["Signed offer received and start date confirmed", "Welcome note sent with where to go and what to bring", "Accounts requested for the role's profile", "Laptop and equipment ordered or set aside", "New hire forms sent", "First week schedule drafted and shared with the manager", "Buddy picked and briefed", "Readiness check done two working days before"] },
      { kind: "h", text: "Day one" },
      { kind: "checks", items: ["Greeted on arrival or on the first call", "Laptop, sign in and email working", "Tour of the tools the team uses every day", "Handbook shared, with the date to acknowledge it", "Lunch or a coffee with the team", "Plan for the rest of the week walked through"] },
      { kind: "h", text: "First week" },
      { kind: "checks", items: ["Right to work documents verified on time", "Role training booked or done", "First real task assigned, with who to ask", "Meet the key people outside the team", "First week check-in held"] },
      { kind: "h", text: "First 30 days" },
      { kind: "checks", items: ["Goals for the first 90 days agreed", "Handbook and policy acknowledgments signed", "Buddy check-ins held", "30 day check-in held", "Onboarding record closed, with notes for next time"] },
    ],
  },
};

const RECRUITING: Topic = {
  key: "recruiting", name: "Recruiting contractors", docs: ["agreement"],
  match: /\b(contract (recruiters?|sourcers?)|recruit\w*|recruiting agenc(y|ies)|sourcers?)\b/i,
  strong: /\b(candidate files?|candidates?|recruit\w*)\b/i,
  slots: {
    examples: [{ kind: "ul", items: [
      "Candidate profiles, résumés, contact details, interview notes and scorecards.",
      "Open roles, hiring plans, headcount, and pay ranges for roles not yet posted.",
      "The names of hiring managers and interviewers, and how the Company decides.",
      "The applicant tracking system, its logins, reports and exports.",
      "Interview questions, assessments and other hiring materials.",
      "Anything marked confidential, or that a reasonable person would treat as confidential.",
    ] }],
  },
};

const ENROLLMENT: Topic = {
  key: "enrollment", name: "Open enrollment", docs: ["faq"],
  match: /\b(enrol\w*|benefits?)\b/i,
  strong: /\b(open enrol\w*|benefits enrol\w*)\b/i,
  vars: { subject: "open enrollment for next year's benefits" },
  slots: {
    faqs: [
      { kind: "h", text: "Enrollment basics" },
      { kind: "qa", q: "What is open enrollment?", a: "The once a year window to choose or change your benefits for the coming plan year. Outside it, changes are allowed only after a qualifying life event." },
      { kind: "qa", q: "When does it close?", a: "Please make your choices by {{act_by}}.", when: "act_by" },
      { kind: "qa", q: "When does it close?", a: "The closing date is in the enrollment email and on the benefits site. Choices made after it cannot be accepted.", unless: "act_by" },
      { kind: "qa", q: "Do I have to do anything?", a: "If you want to keep your current choices, check whether your plans carry over; some accounts need a new choice every year. If you want to change anything, you must enroll before the window closes." },
      { kind: "qa", q: "What happens if I do nothing?", a: "Most plans roll over as they are. Accounts that need a yearly choice end at the end of the plan year." },
      { kind: "h", text: "Making changes" },
      { kind: "qa", q: "How do I enroll?", a: "Sign in to the benefits site, review each plan, make your choices, and save the confirmation page. The confirmation is your record." },
      { kind: "qa", q: "Can I add or remove a dependent?", a: "Yes, during enrollment. You may be asked for documents that show the relationship; upload them before the window closes." },
      { kind: "qa", q: "Can I change my choices later?", a: "Only after a qualifying life event, such as a change in family or a move, and usually within 30 days of it. Ask the people team for the list." },
      { kind: "h", text: "Costs" },
      { kind: "qa", q: "Where can I see what each plan costs?", a: "Each plan's cost per pay period is on the benefits site and in the plan comparison guide." },
      { kind: "qa", q: "When do new deductions start?", a: "On the first payroll of the new plan year. Check your first pay statement and tell the people team if something looks wrong." },
      { kind: "h", text: "Help" },
      { kind: "qa", q: "Who can help me choose?", a: "The people team can explain how the plans work, but cannot choose for you. The plan providers' help lines can answer detailed questions." },
      { kind: "qa", q: "I need this information in another format.", a: "Ask {{owner}}, and it will be provided in a format that works for you." },
    ],
  },
};

export const TOPICS: Topic[] = [TRAVEL, REMOTE, ONBOARDING, RECRUITING, ENROLLMENT];
export const topicOf = (key: string | null | undefined) => TOPICS.find((t) => t.key === key) ?? null;

/** The topic pack for this document and card, or null. The title decides first; the notes are read only when the title says nothing. */
export function pickTopic(type: DocType, card: { title: string; detail?: string | null; sourceQuote?: string }): string | null {
  const fits = TOPICS.filter((t) => t.docs.includes(type));
  const inTitle = fits.find((t) => t.match.test(card.title ?? ""));
  if (inTitle) return inTitle.key;
  // Never the project name: "Q1 hiring and onboarding" must not turn an interview SOP into the onboarding steps.
  const rest = [card.detail ?? "", card.sourceQuote ?? ""].join(" \n ");
  return fits.find((t) => t.strong.test(rest))?.key ?? null;
}
