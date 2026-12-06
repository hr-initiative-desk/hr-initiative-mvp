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

const ELIGIBILITY: Topic = {
  key: "eligibility", name: "Dependent eligibility", docs: ["policy"],
  match: /\bdependent (eligibility|coverage)\b|\bdependents? polic(y|ies)\b/i,
  strong: /\bdependent eligibility\b/i,
  vars: { subject: "who an employee may cover on the company's benefit plans" },
  slots: {
    terms: [{ kind: "ul", items: [
      "Dependent: a person an employee may add to a benefit plan under that plan's own rules.",
      "Qualifying life event: a change, such as a marriage, a birth or adoption, or a loss of other coverage, that lets an employee change choices during the plan year.",
      "Plan year: the twelve months a set of benefit choices covers, starting on the first day of the new year's coverage.",
      "Proof of eligibility: a document that shows the relationship, such as a marriage certificate, a birth certificate or a court order.",
    ] }],
    rules: [
      { kind: "p", lead: "Who can be covered", text: "Where a plan allows it, an employee may cover:" },
      { kind: "ul", items: [
        "A spouse or a domestic partner, as each plan defines them.",
        "Children up to the end of the month they turn 26, whether or not they live at home, study or are married.",
        "Children of any age who depend on the employee because they cannot support themselves, as the plan defines it.",
        "Children placed for adoption, stepchildren, and children under a legal guardianship or a court order.",
      ] },
      { kind: "p", lead: "Proof of eligibility", text: "Each new dependent needs proof of eligibility within 30 days of being added. Coverage for a dependent without proof ends on the last day of the month the 30 days run out, and can be restored once the proof arrives within the plan year." },
      { kind: "p", lead: "When coverage starts", text: "A dependent added at open enrollment is covered from the first day of the new plan year. A dependent added after a qualifying life event is covered from the date of the event or the first of the next month, as the plan says." },
      { kind: "p", lead: "Changes during the year", text: "Outside open enrollment, dependents can be added or removed only after a qualifying life event, and the change must be asked for within 30 days of the event." },
      { kind: "p", lead: "When coverage ends", text: "A dependent's coverage ends on the last day of the month in which they stop being eligible. The employee tells the people team within 30 days, so that nobody is charged for coverage they cannot use." },
      { kind: "p", lead: "Checks", text: "The company may ask employees to confirm their dependents' eligibility from time to time. A dependent who is not eligible is removed going forward. An honest mistake reported promptly is simply corrected." },
      { kind: "p", lead: "Privacy", text: "Proof of eligibility is seen only by the benefits team and the plan administrator, kept in the benefits system, and deleted once it is no longer needed, as the law allows." },
    ],
    related: [{ kind: "ul", items: ["Benefits FAQ", "Each plan's summary plan description", "Payroll deduction procedure (SOP)", "Open enrollment checklist"] }],
  },
};

const PAYROLL: Topic = {
  key: "payroll", name: "Payroll deduction changes", docs: ["sop"],
  match: /\b(payroll )?deduction (procedure|process|changes?)\b|\bpayroll deductions?\b/i,
  strong: /\bpayroll deductions?\b/i,
  vars: { subject: "changes to payroll deductions", scope: "every new, changed or ended deduction, from the signed request to the first pay statement that shows it" },
  slots: {
    roles: [{ kind: "grid", head: ["Role", "Responsible for"], rows: [
      ["Payroll specialist ({{owner}})", "Enters each change, checks the payroll preview, and keeps the record."],
      ["Benefits partner", "Sends benefit elections to payroll and does the second check."],
      ["Employee", "Signs any deduction they choose, and checks their first pay statement after a change."],
      ["Approver", "Signs off on corrections that repay or recover money."],
    ] }],
    inputs: [{ kind: "ul", items: ["The benefit election or the employee's signed deduction authorization", "The list of deduction codes and whether each is taken before or after tax", "The payroll calendar with each cutoff date", "The plan cost table for the plan year"] }],
    steps: [{ kind: "grid", head: ["Step", "What to do", "Who", "When"], rows: [
      ["1", "Receive the change and check it is complete and signed.", "Payroll", "On receipt"],
      ["2", "Check the payroll calendar. A change after the cutoff goes in the next cycle, and the employee is told.", "Payroll", "Same day"],
      ["3", "Match the deduction code, and whether it is taken before or after tax, to the plan.", "Payroll", "Before cutoff"],
      ["4", "Enter the change with its effective date.", "Payroll", "Before cutoff"],
      ["5", "Second check: compare the entry with the source document.", "Benefits partner", "Before cutoff"],
      ["6", "Run the payroll preview and compare deduction totals with the last cycle. Explain every difference.", "Payroll", "Preview day"],
      ["7", "Confirm the change shows on the employee's pay statement.", "Payroll", "Pay day"],
      ["8", "Correct any error in the next cycle, never recovering more in one paycheck than the law allows, with the employee's written agreement for any catch up.", "Payroll and approver", "Next cycle"],
      ["9", "File the source document and the check with the change.", "Payroll", "Pay day"],
    ] }],
    checks: [{ kind: "checks", items: ["Deduction totals match the expected change from the last cycle", "Every change has a source document and a second check", "The carrier or provider file matches what payroll deducted", "Employees with a change were told when it starts"] }],
    issues: [{ kind: "grid", head: ["If", "Then"], rows: [
      ["A change arrives after the cutoff", "Enter it for the next cycle and tell the employee the date it starts."],
      ["The wrong amount was deducted", "Tell the employee, refund or agree a catch up in writing, and record the fix."],
      ["A deduction code does not exist yet", "Stop. Ask {{owner}} and the system owner; never borrow another code."],
      ["An employee disputes a deduction", "Pause the change if it is not yet run, check the source, and answer within 5 working days."],
    ] }],
    related: [{ kind: "ul", items: ["Benefits FAQ", "Deduction authorization form", "Payroll calendar", "Dependent eligibility policy"] }],
  },
};

const CUTOVER: Topic = {
  key: "cutover", name: "Payroll cutover test", docs: ["checklist"],
  match: /\b(cutover|parallel (run|test)|go[- ]live)\b/i,
  strong: /\b(cutover|parallel run)\b/i,
  slots: {
    phases: [
      { kind: "h", text: "Before the test" },
      { kind: "checks", items: ["Test pay period chosen, and a freeze on changes agreed", "Test group covers salaried, hourly, part time, new and leaving employees", "Last live payroll register exported as the baseline", "Every earning and deduction code mapped to the new system", "Tax setup checked for every work location", "Bank file format confirmed with the bank", "Who signs off is named: payroll, HR and finance"] },
      { kind: "h", text: "During the test" },
      { kind: "checks", items: ["Same pay period run in both systems", "Gross pay compared for every employee", "Each deduction compared line by line", "Taxes compared for every employee", "Net pay compared for every employee", "Employer costs compared", "Every difference logged with its cause"] },
      { kind: "h", text: "After the test" },
      { kind: "checks", items: ["Every difference explained or fixed", "Fixed items run again and matched", "Bank test file accepted", "Finance reports checked", "Sign off recorded by payroll, HR and finance", "Go or no go decision written down, with the date of the first live run"] },
    ],
  },
};

const HANDBOOK: Topic = {
  key: "handbook", name: "Employee handbook", docs: ["faq"],
  match: /\bhandbook\b/i,
  strong: /\bhandbook\b/i,
  vars: { subject: "the refreshed employee handbook" },
  slots: {
    faqs: [
      { kind: "h", text: "The basics" },
      { kind: "qa", q: "What is the employee handbook?", a: "The one place that sets out how {{company}} works: our policies, what you can expect from us, and what we expect from you." },
      { kind: "qa", q: "Why is it being refreshed?", a: "Some sections were out of date, some policies were spread across several places, and the law changed in a few areas. The new version brings it all together in plain words." },
      { kind: "qa", q: "What changed?", a: "Each changed section is marked in the summary page at the front of the handbook, with a line on what is different." },
      { kind: "h", text: "What to do" },
      { kind: "qa", q: "Do I have to sign anything?", a: "Yes. Please sign the acknowledgment by {{act_by}}. It confirms you received and read the handbook; it does not change your contract.", when: "act_by" },
      { kind: "qa", q: "Do I have to sign anything?", a: "Yes. Please sign the acknowledgment by the date in the rollout email. It confirms you received and read the handbook; it does not change your contract.", unless: "act_by" },
      { kind: "qa", q: "Where can I find it?", a: "On the people team's page, as a document you can search, and in print on request." },
      { kind: "qa", q: "What if the handbook and my contract say different things?", a: "Your contract, a collective agreement or the law wins where it gives you more. Tell the people team, and the handbook will be fixed." },
      { kind: "h", text: "Using it" },
      { kind: "qa", q: "Who do I ask about a section?", a: "Your manager first, or {{owner}} for anything your manager cannot answer." },
      { kind: "qa", q: "What if no policy covers my situation?", a: "Ask before acting. A question that comes up often becomes a new section in the next version." },
      { kind: "qa", q: "Can I suggest a change?", a: "Yes. Send it to {{owner}}. Every suggestion is read, and the revision history shows what changed and why." },
    ],
  },
};

const INTERVIEWS: Topic = {
  key: "interviews", name: "Interviewing", docs: ["sop", "checklist"],
  match: /\binterview (process|loop|plan)\b|\b(fair|structured) interviewing\b/i,
  strong: /\binterview (process|loop|plan)\b/i,
  vars: { subject: "interviewing for open roles", scope: "every interview loop, from an approved role to the hiring decision" },
  slots: {
    roles: [{ kind: "grid", head: ["Role", "Responsible for"], rows: [
      ["Recruiter ({{owner}})", "Runs this procedure, briefs interviewers, and keeps the candidate informed."],
      ["Hiring manager", "Agrees the skills and the scorecard, and makes the decision with the debrief."],
      ["Interviewers", "Assess only the skills they own, with the shared questions, and score on their own."],
      ["Coordinator", "Schedules interviews and sends the candidate the plan."],
    ] }],
    inputs: [{ kind: "ul", items: ["The approved role and its job description", "A scorecard with four to six skills, each with what good looks like", "The interview plan: who assesses which skill", "A shared question set for each skill", "How a candidate asks for an adjustment to the process"] }],
    steps: [{ kind: "grid", head: ["Step", "What to do", "Who", "When"], rows: [
      ["1", "Kickoff with the hiring manager: agree the skills, the scorecard, the loop and the timeline.", "Recruiter", "Before posting"],
      ["2", "Build the interview plan so each skill has one owner and nothing is assessed twice.", "Recruiter", "Before posting"],
      ["3", "Brief interviewers on the scorecard, their questions and fair interviewing.", "Recruiter", "Before the first interview"],
      ["4", "Schedule, send the plan, and ask whether the candidate needs any adjustment.", "Coordinator", "Within 2 working days of the screen"],
      ["5", "Interview with the same core questions for every candidate, noting evidence.", "Interviewers", "Interview day"],
      ["6", "Score each skill on your own and submit before talking to anyone.", "Interviewers", "Within 24 hours"],
      ["7", "Debrief on the evidence, skill by skill. Record the decision and the reason.", "Hiring manager", "Within 2 working days of the last interview"],
      ["8", "Tell the candidate the decision either way, and offer feedback.", "Recruiter", "Within 2 working days of the debrief"],
      ["9", "Keep notes and scorecards in the applicant tracking system only.", "Recruiter", "Same week"],
    ] }],
    checks: [{ kind: "checks", items: ["Every candidate for the role met the same loop", "Every scorecard was submitted before the debrief", "The decision and its reason are recorded", "Every candidate heard back, whatever the outcome"] }],
    issues: [{ kind: "grid", head: ["If", "Then"], rows: [
      ["An interviewer cannot make it", "Swap in a briefed interviewer for the same skills, or move the slot; never skip the skill."],
      ["Scorecards disagree sharply", "Discuss the evidence in the debrief; if it is thin, add one focused follow up."],
      ["A question strays into a protected subject", "The recruiter notes it, the answer is disregarded, and the interviewer is briefed again."],
      ["The candidate asks for an adjustment", "Make it, quietly and quickly, and tell only the people who need to know."],
    ] }],
    related: [{ kind: "ul", items: ["Fair interviewing checklist", "Scorecard template", "Candidate data retention policy", "Offer letter"] }],
    phases: [
      { kind: "h", text: "Before the interview" },
      { kind: "checks", items: ["Read the job description and the scorecard", "Know which skills you own, and only those", "Prepare the shared core questions for your skills", "Tell the recruiter about any conflict of interest", "Read the candidate's own materials, nothing else"] },
      { kind: "h", text: "In the interview" },
      { kind: "checks", items: ["Introduce yourself and say how the time will run", "Ask the same core questions as for every candidate", "Follow up on evidence: what they did, how, and what happened", "Never ask about age, family plans, health, religion, nationality or other protected traits", "Leave time for the candidate's questions", "Note what was said, not impressions"] },
      { kind: "h", text: "After the interview" },
      { kind: "checks", items: ["Score each skill with evidence within 24 hours", "Submit before the debrief and before talking to other interviewers", "Keep notes in the applicant tracking system only", "Raise any concern about the process with the recruiter"] },
    ],
  },
};

const ACCESS: Topic = {
  key: "access", name: "System access", docs: ["sop"],
  match: /\b(it|system|systems) access\b|\baccess requests?\b/i,
  strong: /\b(access request|system access)\b/i,
  vars: { subject: "requests to grant, change or remove access to company systems", scope: "every account and permission, from the first request to removal on the last day" },
  slots: {
    roles: [{ kind: "grid", head: ["Role", "Responsible for"], rows: [
      ["Manager", "Asks for the access a role needs, and for its removal when the role changes."],
      ["IT partner ({{owner}})", "Runs this procedure, creates and removes accounts, and keeps the record."],
      ["System owner", "Approves anything beyond the standard profile for their system."],
      ["People team", "Tells IT about every start, move and last day."],
    ] }],
    inputs: [{ kind: "ul", items: ["The access request form", "The standard access profile for each role", "The list of systems and their owners", "The people team's start, move and leaver notices"] }],
    steps: [{ kind: "grid", head: ["Step", "What to do", "Who", "When"], rows: [
      ["1", "Submit the request with the role, the systems and the date access is needed.", "Manager", "5 working days before"],
      ["2", "Check it against the role's standard profile. Anything extra needs the system owner.", "IT", "On receipt"],
      ["3", "Approve or decline extra access, with a reason.", "System owner", "Within 2 working days"],
      ["4", "Create the accounts with the least access the role needs, and turn on two step sign in.", "IT", "Before the start date"],
      ["5", "Send sign in details through a separate secure channel. Never send a password by email.", "IT", "The day before"],
      ["6", "Confirm the first sign in works.", "IT with the new start", "Day 1"],
      ["7", "On a role change, add what is new and remove what is no longer needed the same day.", "IT", "On the change"],
      ["8", "Remove all access on the last working day.", "IT", "By the end of the last day"],
      ["9", "Review every system's user list.", "System owners", "Every quarter"],
    ] }],
    checks: [{ kind: "checks", items: ["Every account traces to an approved request", "Two step sign in is on for every account", "Leavers lost all access on their last day", "The quarterly review found no unknown accounts"] }],
    issues: [{ kind: "grid", head: ["If", "Then"], rows: [
      ["Access is needed today", "The system owner approves in writing; IT grants it and records the reason."],
      ["An account has no matching request", "Suspend it, tell the system owner, and find out why."],
      ["Someone left and still has access", "Remove it at once, check what was used, and tell {{owner}}."],
      ["A shared account is asked for", "Decline it; create named accounts instead."],
    ] }],
    related: [{ kind: "ul", items: ["Access request form", "Information security policy", "Onboarding procedure (SOP)", "Offboarding checklist"] }],
  },
};

const CANDIDATE_DATA: Topic = {
  key: "candidate-data", name: "Candidate data", docs: ["policy"],
  match: /\b(candidate|applicant) (data|privacy|records?)\b/i,
  strong: /\b(candidate|applicant) (data|privacy)\b/i,
  vars: { subject: "personal information about job candidates" },
  slots: {
    terms: [{ kind: "ul", items: [
      "Candidate data: any information about a person who applies for, or is considered for, a role.",
      "Applicant tracking system: the system where candidate data is kept.",
      "Retention period: how long candidate data is kept before it is deleted.",
    ] }],
    rules: [
      { kind: "p", lead: "What we collect", text: "Only what the hiring decision needs: contact details, the résumé and application answers, interview notes, scorecards and any assessment results. We do not ask about protected traits unless the law requires it, and then we keep those answers apart and never show them to the hiring team." },
      { kind: "p", lead: "Where it lives", text: "In the applicant tracking system only. Not in email folders, spreadsheets, chat threads, personal drives or printed copies left on desks." },
      { kind: "p", lead: "Who can see it", text: "The recruiter, the hiring team for that role, and the people team. It is shared outside the company only with a vendor bound by a written agreement to protect it." },
      { kind: "p", lead: "How long we keep it", text: "For a candidate who is not hired, 12 months after the decision, unless the law requires longer or the candidate agrees to be considered for future roles. For a candidate who is hired, the data moves to their employee file." },
      { kind: "p", lead: "Candidates' requests", text: "A candidate may ask to see, correct or delete their data, as the law where they live allows. We answer within 30 days." },
      { kind: "p", lead: "Deletion", text: "The applicant tracking system deletes candidate data at the end of the retention period. Anyone holding a copy elsewhere deletes it the same day they find it." },
      { kind: "p", lead: "If something goes wrong", text: "Tell {{owner}} within 24 hours of learning that candidate data may have been lost or seen by someone who should not have it." },
    ],
    related: [{ kind: "ul", items: ["Candidate privacy notice on the careers page", "Interview process (SOP)", "Confidentiality agreement for contract recruiters", "Information security policy"] }],
  },
};

const CANDIDATES: Topic = {
  key: "candidates", name: "Candidate questions", docs: ["faq"],
  match: /\bcandidate (experience|questions?)\b/i,
  strong: /\bcandidate experience\b/i,
  vars: { subject: "applying and interviewing with {{company}}" },
  slots: {
    faqs: [
      { kind: "h", text: "Applying" },
      { kind: "qa", q: "What are the steps?", a: "An application review, a short call with a recruiter, an interview loop with the team, and a decision. The recruiter tells you who you will meet before each step." },
      { kind: "qa", q: "How long does it take?", a: "Usually three to four weeks from application to decision. If anything slows down, your recruiter will tell you." },
      { kind: "qa", q: "Can I ask for an adjustment to the interviews?", a: "Yes. Tell your recruiter what would help, such as more time, a different format or a quiet room. You do not need to say why." },
      { kind: "h", text: "Decisions" },
      { kind: "qa", q: "When will I hear back?", a: "Within two working days of your last interview, whatever the outcome." },
      { kind: "qa", q: "Can I get feedback?", a: "Yes. Ask your recruiter, and they will share what the team saw against the skills for the role." },
      { kind: "qa", q: "Can I apply again?", a: "Yes. We welcome applications for other roles, and for the same role after six months." },
      { kind: "h", text: "Your information" },
      { kind: "qa", q: "What do you do with my information?", a: "We use it only for hiring, keep it in one secure system, and delete it 12 months after a decision unless you agree to be considered for future roles." },
      { kind: "qa", q: "Can I ask you to delete it?", a: "Yes. Ask your recruiter or {{owner}}, and we will confirm within 30 days." },
      { kind: "h", text: "Help" },
      { kind: "qa", q: "Who do I contact?", a: "Your recruiter for anything about your application, or {{owner}} for anything else." },
    ],
  },
};

export const TOPICS: Topic[] = [TRAVEL, REMOTE, ELIGIBILITY, CANDIDATE_DATA, PAYROLL, ACCESS, INTERVIEWS, ONBOARDING, CUTOVER, RECRUITING, ENROLLMENT, HANDBOOK, CANDIDATES];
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
