// Reminders and calendar downloads (bell, card drawer, project page). Kept apart from copy.ts so parallel PRs do not collide.
import { shortDate } from "@/ui/format";
import type { ReminderCopy } from "@/lib/reminders/reminders";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const dayWord = (n: number) => (n < 0 ? `${plural(-n, "day")} late` : n === 0 ? "due today" : n === 1 ? "due tomorrow" : `due in ${n} days`);

export const reminders = {
  bell: "Reminders",
  bellCount: (n: number) => (n ? `Reminders, ${n} new` : "Reminders"),
  inboxTitle: "Reminders",
  empty: "Nothing yet. Set a reminder on a card or a project and it shows up here when it is time.",
  fired: "Due now",
  upcoming: "Coming up",
  close: "Close reminders",
  remove: (t: string) => `Remove reminder for ${t}`,
  sample: "Sample",
  sampleNote: "The demo set three sample reminders. They go off in the first two minutes so you can see how it works.",
  at: (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  notifyOn: "Also show them as browser notifications",
  notifyBlocked: "Browser notifications are blocked for this site. Reminders still show here.",
  notifyActive: "Browser notifications are on.",
  privacy: "Reminders are kept in this browser, for you only. Notifications never show a sealed card's title.",
  toast: (t: string) => `Reminder: ${t}`,

  // Setting one (card drawer and project page)
  set: "Remind me",
  setCardNote: "The desk reminds you here, and with a browser notification if you allow it.",
  dayBefore: "Day before, 9 AM",
  morningOf: "Morning of, 9 AM",
  custom: "Pick a time",
  customLabel: "Reminder time",
  customSet: "Set",
  needsDate: "Set a due date first for day based reminders.",
  passed: "That time has already passed.",
  saved: (when: string) => `Reminder set for ${when}.`,
  removed: "Reminder removed.",
  current: "Your reminders",

  // Calendar
  calendar: "Add to calendar",
  calendarCard: "Download .ics",
  calendarCardTitle: "One event on the due date with an alert at 9 AM the day before. Opens in Google Calendar, Outlook or Apple Calendar.",
  calendarProject: "Project dates (.ics)",
  calendarMine: "My due dates (.ics)",
  calendarAll: "All due dates (.ics)",
  calendarNone: "No open cards with a due date yet.",
  calendarDone: (n: number) => `Downloaded ${plural(n, "due date")}. Open the file to add it to your calendar.`,
  calendarNote: "Each file adds the due dates as all-day events. Sealed cards go in as \"Private HR card due\", with no title.",
  calName: {
    mine: "My HR due dates",
    all: "HR desk due dates",
  },
  cardFile: "hr-card",
} as const;

export const reminderText: ReminderCopy = {
  noProject: "Cards with no project",
  sealedTitle: "A private HR card needs you",
  sealedBody: "Open HR Initiative Desk to see it.",
  cardBody: (due, owner, now) => {
    if (!due) return owner ? `Owner: ${owner}` : "No due date";
    const [y, m, d] = due.split("-").map(Number) as [number, number, number];
    const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
    return `${shortDate(due)}, ${dayWord(days)}${owner ? `. Owner: ${owner}` : ""}`;
  },
  projectBody: (open, soon) => `${plural(open, "open card")}, ${soon} due in the next 3 days`,
};

export const google = {
  off: "Google Calendar sync is not switched on for this site yet. The .ics files above already work in Google Calendar.",
  connect: "Connect Google Calendar",
  connectNote: "Puts your open cards' due dates on your own Google Calendar and keeps them up to date. Sealed cards are never sent.",
  connected: "Google Calendar connected",
  syncNow: "Sync now",
  syncing: "Syncing",
  disconnect: "Disconnect",
  note: "Due dates update on their own when they change. Sealed cards are never sent to Google.",
  reconnect: "Google asked to sign in again. Connect once more to keep syncing.",
  failed: "Could not reach Google Calendar. Try Sync now in a minute.",
  synced: (n: number, removed: number, failed: number) => `Synced ${n} due date${n === 1 ? "" : "s"}${removed ? `, removed ${removed}` : ""}${failed ? `, ${failed} failed` : ""}.`,
} as const;

/** Settings, Connections: the Google Calendar health card and its options. */
export const googleHealth = {
  title: "Google Calendar",
  lead: "Puts your open cards' due dates on your own Google Calendar as all-day events. Sealed cards are never sent.",
  off: "Not switched on for this site yet. The .ics downloads in the bell still work in Google Calendar.",
  notConnected: "Not connected",
  healthy: "Healthy",
  attention: "Needs attention",
  checking: "Checking",
  signals: "Signals",
  connection: "Connection",
  connectedSince: (d: string) => `Connected ${d}`,
  access: "Google sign-in",
  accessOk: "Accepted",
  accessReconnect: "Google asked to sign in again",
  accessDown: "Google did not answer",
  refresh: "Stays signed in",
  refreshYes: "Yes, renews on its own",
  refreshNo: "No, expires within the hour. Reconnect to fix",
  calendar: "Calendar reachable",
  calendarYes: "Yes",
  calendarNo: "No",
  events: "On your calendar",
  eventsN: (n: number) => `${n} event${n === 1 ? "" : "s"} from this desk`,
  lastSync: "Last sync",
  never: "Not yet on this browser",
  at: (when: string) => when,
  result: (a: number, r: number, f: number, u: number) => `${a} added or updated, ${u} already current${r ? `, ${r} removed` : ""}${f ? `, ${f} failed` : ""}`,
  lastError: "Last error",
  none: "None",
  errorHint: "Google's own reason. Rate limits clear on their own; press Sync now again in a minute.",
  testingNote: "While this site's Google app is in Testing, Google ends the connection after 7 days. Press Connect again if it asks.",
  settings: "Options",
  auto: "Sync automatically",
  autoHint: "Pushes due dates again a few seconds after they change.",
  who: "Which cards",
  whoAll: "All open cards I can see",
  whoMine: "Only cards I own",
  remind: "Google reminder",
  remindDay: "Day before, 9 AM",
  remindTwo: "Two days before, 9 AM",
  remindNone: "None",
  recheck: "Check now",
  resync: "Resync everything",
  resyncHint: "Rewrites every event, useful after changing the reminder.",
} as const;
