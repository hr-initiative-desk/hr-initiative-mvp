import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { dueNow, fireTime, inAppText, outsideText, parseReminders, sampleReminders, upsert, type Reminder, type ReminderCopy } from "./reminders";
import { dueEvents, SEALED_EVENT_TITLE } from "@/lib/calendar/due";
import { buildIcs } from "@/lib/calendar/ics";

const item = (o: Partial<Item>): Item => ({ id: "i", workspaceId: "w", createdBy: "u", proposalId: null, title: "T", detail: null, status: "open", ownerName: null, dueDate: null, hrFunction: "benefits", sealed: false, sourceQuote: "", project: "P", ...o });
const c: ReminderCopy = { noProject: "No project", sealedTitle: "A private card is due", sealedBody: "Open the desk to see it.", cardBody: (d) => `Due ${d}`, projectBody: (o, s) => `${o} open, ${s} soon` };
const r = (o: Partial<Reminder>): Reminder => ({ id: "r", target: { kind: "card", id: "a" }, when: "day_before", at: null, createdAt: "2026-12-01T00:00:00Z", firedAt: null, readAt: null, ...o });

const items = [
  item({ id: "a", title: "Send survey", dueDate: "2026-12-09", ownerName: "Elena" }),
  item({ id: "s", title: "Secret case", dueDate: "2026-12-08", sealed: true }),
  item({ id: "d", title: "Done", dueDate: "2026-12-07", status: "done" }),
];

describe("fireTime", () => {
  it("day before and morning of fire at 9 AM local and follow the card's date", () => {
    expect(fireTime(r({}), items)!.getDate()).toBe(8);
    expect(fireTime(r({}), items)!.getHours()).toBe(9);
    expect(fireTime(r({ when: "morning_of" }), items)!.getDate()).toBe(9);
    const moved = items.map((i) => (i.id === "a" ? { ...i, dueDate: "2026-12-20" } : i));
    expect(fireTime(r({}), moved)!.getDate()).toBe(19);
  });
  it("is null without a date, for a done card, and for a bad custom time", () => {
    expect(fireTime(r({ target: { kind: "card", id: "d" } }), items)).toBeNull();
    expect(fireTime(r({ target: { kind: "card", id: "zz" } }), items)).toBeNull();
    expect(fireTime(r({ when: "custom", at: "nope" }), items)).toBeNull();
  });
  it("a project uses its goal date, else its soonest open card", () => {
    const t = { kind: "project" as const, key: "P" };
    expect(fireTime(r({ target: t, when: "morning_of" }), items)!.getDate()).toBe(8);
    expect(fireTime(r({ target: t, when: "morning_of" }), items, [{ project: "P", date: "2026-12-31" }])!.getDate()).toBe(31);
  });
});

describe("dueNow", () => {
  it("returns unfired reminders whose time passed, never one for a card the viewer cannot read", () => {
    const now = new Date(2026, 11, 8, 10);
    const list = [r({ id: "1" }), r({ id: "2", firedAt: "x" }), r({ id: "3", target: { kind: "card", id: "gone" }, when: "custom", at: "2026-12-01T00:00:00Z" }), r({ id: "4", when: "morning_of" })];
    expect(dueNow(list, items, [], now).map((x) => x.id)).toEqual(["1"]);
  });
});

describe("text", () => {
  const now = new Date(2026, 11, 6, 10);
  it("in app shows the readable card's title; outside the app a sealed card is never named", () => {
    const sealed = r({ target: { kind: "card", id: "s" } });
    expect(inAppText(sealed, items, c, now)!.title).toBe("Secret case");
    const out = outsideText(sealed, items, c, now)!;
    expect(out.title).toBe("A private card is due");
    expect(JSON.stringify(out)).not.toContain("Secret");
    expect(outsideText(r({}), items, c, now)!.title).toBe("Send survey");
  });
  it("a project reminder gives counts only", () => {
    const t = inAppText(r({ target: { kind: "project", key: "P" } }), items, c, now)!;
    expect(t).toEqual({ title: "P", body: "2 open, 2 soon", sealed: false });
    expect(JSON.stringify(t)).not.toContain("Secret");
  });
  it("a project with only sealed cards is never named outside the app", () => {
    const only = [item({ id: "z", title: "Hidden", project: "Case J", sealed: true, dueDate: "2026-12-08" })];
    const out = outsideText(r({ target: { kind: "project", key: "Case J" } }), only, c, now)!;
    expect(JSON.stringify(out)).not.toContain("Case J");
    expect(outsideText(r({ target: { kind: "project", key: "P" } }), items, c, now)!.title).toBe("P");
  });
  it("is null when the card is no longer readable", () => {
    expect(inAppText(r({ target: { kind: "card", id: "gone" } }), items, c, now)).toBeNull();
  });
});

describe("samples and storage", () => {
  it("seeds two unsealed cards and one project, minutes apart, marked sample", () => {
    let n = 0;
    const s = sampleReminders([...items, item({ id: "b", dueDate: "2026-12-20" })], new Date("2026-12-06T10:00:00Z"), () => `x${n++}`);
    expect(s).toHaveLength(3);
    expect(s.every((x) => x.sample && x.when === "custom")).toBe(true);
    expect(s.some((x) => x.target.kind === "card" && x.target.id === "s")).toBe(false);
    expect(s.map((x) => x.at)).toEqual(["2026-12-06T10:00:20.000Z", "2026-12-06T10:00:50.000Z", "2026-12-06T10:01:30.000Z"]);
  });
  it("upsert replaces the same target and timing; parse drops junk", () => {
    const l = upsert(upsert([], r({ id: "1" })), r({ id: "2" }));
    expect(l.map((x) => x.id)).toEqual(["2"]);
    expect(parseReminders(JSON.stringify([r({}), { id: 1 }, null, r({ when: "bogus" as never })]))).toHaveLength(1);
    expect(parseReminders("{bad")).toEqual([]);
  });
});

describe("dueEvents", () => {
  it("leaves out done and undated cards and never names a sealed one", () => {
    const ev = dueEvents(items, { origin: "https://x.test" });
    expect(ev.map((e) => e.uid)).toEqual(["card-a", "card-s"]);
    expect(ev[1]).toMatchObject({ title: SEALED_EVENT_TITLE, private: true });
    const ics = buildIcs("Mine", ev);
    expect(ics).not.toContain("Secret");
    expect(ics).toContain("Owner: Elena");
  });
});
