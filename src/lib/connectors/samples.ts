// Fictional meetings for the sample mode: the same shape a live sync returns, so judges see the whole loop without an account.
// Every name and event here is invented.
import type { ConnectorId, SyncedMeeting } from "./registry";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export function sampleMeetings(id: ConnectorId): SyncedMeeting[] {
  if (id === "granola") {
    return [
      {
        externalId: "sample-granola-1", kind: "summary", url: null, date: daysAgo(1), title: "Q1 new hire onboarding refresh",
        text: `Attendees: Sam Okafor, Priya Shah, Marcus Lee\n\n### Onboarding refresh\n\n- New hire welcome kit is out of date; Priya Shah will update the kit and the first-week checklist by January 9.\n- Managers skip the 30-day check-in. Marcus Lee will add an automatic calendar reminder for every manager by next Friday.\n- IT laptop setup still takes three days. Someone should ask IT for a same-day setup plan (no owner agreed).\n\n### Decisions\n\n- Buddy program stays, but buddies get a one-page guide. Priya Shah owns the guide, due January 16.`,
      },
      {
        externalId: "sample-granola-2", kind: "summary", url: null, date: daysAgo(0), title: "People team weekly",
        text: `Attendees: Sam Okafor, Dana Ortiz, Marcus Lee\n\n### Benefits\n\n- Open enrollment reminder email goes out Monday. Dana Ortiz sends it by December 8.\n\n### Employee relations\n\n- An employee asked for a schedule change as a medical accommodation. Dana Ortiz will start the interactive process and meet the employee by December 10.\n\n### Hiring\n\n- Two recruiter seats are open. Marcus Lee will post both roles by December 12.`,
      },
    ];
  }
  return [
    {
      externalId: "sample-tactiq-1", kind: "summary", url: null, date: daysAgo(2), title: "Handbook review with Legal",
      text: `Meeting recap\n\nThe team reviewed the 2027 handbook draft with Legal.\n\nAction items\n- Jordan Kim will send the remote work policy redline to Legal by December 11.\n- Jordan Kim will update the PTO carryover section once Finance confirms the cap.\n- Legal will review the new state notices; no owner named on the People side.\n\nDecisions\n- The handbook goes live February 1.`,
    },
    {
      externalId: "sample-tactiq-2", kind: "transcript", url: null, date: daysAgo(0), title: "Recruiting sync",
      text: `Avery: Let's go through the open reqs.\nSam: The senior engineer role has three finalists. I'll schedule the panel interviews by Wednesday.\nAvery: Good. And the offer template still has the old benefits summary.\nSam: I can fix the offer template by December 9.\nAvery: Someone needs to look at our interview scorecards, they are inconsistent.\nSam: Agreed, let's pick that up next week.`,
    },
    {
      // Not HR work: shows that a webinar is labelled "Probably not HR" and never reads on its own, even with auto-read on.
      externalId: "sample-tactiq-3", kind: "transcript", url: null, date: daysAgo(1), title: "Benefits trends webinar",
      text: `Host: Welcome everyone to this month's benefits trends webinar.\nPanelist: Our survey of 400 companies shows wellbeing stipends are up this year.\nHost: Thanks to our sponsors. Slides go out by email after the session.`,
    },
  ];
}
