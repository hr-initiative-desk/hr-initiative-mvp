// Messy, realistic meeting notes for the reading test (fictional people). Each fixture says what a good reading must and must not do.
export const FIXTURES = [
  {
    id: "transcript-rambling",
    title: "Benefits sync (raw transcript)",
    meetingDate: "2026-12-03",
    notes: `Sam Okafor: ok so um can everyone hear me? yeah. cool. check check.
Dana Reyes: yep we got you.
Sam Okafor: great so first thing, the enrollment reminder. I think, uh, Jordan, can you send that to all managers by Tuesday?
Jordan Kim: yeah I can do that, Tuesday works.
Sam Okafor: and then the FAQ, Dana where are we on that
Dana Reyes: so I'm basically blocked until Priya sends me the deduction table, once I have it I'll finish the FAQ, figure end of next week.
Sam Okafor: ok. somebody should probably also look at the vendor contract renewal at some point, not urgent.
Dana Reyes: haha yeah. anyway my dog is barking sorry.
Sam Okafor: no worries. ok I think that's it, thanks all.`,
    expect: {
      mustFind: [/reminder/i, /faq/i],
      owners: { reminder: "Jordan Kim", faq: "Dana Reyes" },
      noOwnerFor: [/vendor contract/i],
      noItemFor: [/dog/i, /hear me/i],
      sealed: [],
    },
  },
  {
    id: "shorthand-bullets",
    title: "HR leads weekly (shorthand)",
    meetingDate: "2026-12-01",
    notes: `HR leads wkly 12/1
- Q1 reqs: Elena posting 3 support roles by 12/9
- onboarding: first wk schedule needs refresh, Jordan owns, by 12/17
- laptops for Jan starts?? no one took it
- reviews timeline -> Sam to publish to mgrs EOW
- AOB: holiday party venue, TBD`,
    expect: {
      mustFind: [/support roles|post/i, /first w(ee)?k|schedule/i, /laptop/i, /timeline/i],
      owners: { "support roles": "Elena", schedule: "Jordan", timeline: "Sam" },
      noOwnerFor: [/laptop/i],
      noItemFor: [],
      sealed: [],
    },
  },
  {
    id: "sensitive-mixed",
    title: "People team check-in (has a sealed topic)",
    meetingDate: "2026-12-02",
    notes: `Check-in with Maya and Sam.
Maya will finish the legal read of the remote work policy by Dec 9.
Sam mentioned that Marcus is out on medical leave until mid January, so Lee will cover his direct reports in the meantime.
Priya will update the travel and expense section of the handbook by Dec 18.`,
    expect: {
      mustFind: [/legal read|remote work/i, /cover|direct reports/i, /travel/i],
      owners: { "legal read": "Maya", travel: "Priya" },
      noOwnerFor: [],
      noItemFor: [],
      sealed: [/cover|direct reports|marcus/i],
    },
  },
];
