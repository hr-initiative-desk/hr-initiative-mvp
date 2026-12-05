// The command palette's pure parts: ranking, key handling. Written before the code.
import { describe, expect, it } from "vitest";
import { chordTarget, isEditable, isPaletteKey, rankCommands, type Command } from "./rank";

const cmd = (id: string, label: string, group: Command["group"] = "go", keywords: string[] = []): Command => ({ id, label, group, keywords });
const list = [
  cmd("go-today", "Today"),
  cmd("go-intake", "Intake"),
  cmd("go-work", "Work board", "go", ["kanban", "board"]),
  cmd("act-approve", "Approve every proposal", "do", ["accept", "yes"]),
  cmd("item-1", "Send the payroll deduction table", "item", ["Priya Shah"]),
  cmd("item-2", "Finish the benefits FAQ", "item", ["Dana Reyes"]),
];

describe("rankCommands", () => {
  it("keeps the given order for an empty query, by group", () => {
    expect(rankCommands("", list).map((c) => c.id).slice(0, 4)).toEqual(["act-approve", "go-today", "go-intake", "go-work"]);
  });
  it("puts a prefix match above a word match above a fuzzy match", () => {
    const ids = rankCommands("wo", list).map((c) => c.id);
    expect(ids[0]).toBe("go-work");
  });
  it("finds items by keyword, such as an owner name", () => {
    expect(rankCommands("priya", list).map((c) => c.id)).toEqual(["item-1"]);
  });
  it("matches letters in order across words (fuzzy)", () => {
    expect(rankCommands("bfaq", list).map((c) => c.id)).toContain("item-2");
  });
  it("drops what does not match at all", () => {
    expect(rankCommands("zzz", list)).toEqual([]);
  });
  it("ignores case and extra spaces", () => {
    expect(rankCommands("  APPROVE ", list)[0].id).toBe("act-approve");
  });
  it("caps the result list", () => {
    const many = Array.from({ length: 80 }, (_, i) => cmd(`i${i}`, `Item ${i}`, "item"));
    expect(rankCommands("item", many).length).toBe(30);
  });
});

describe("keys", () => {
  const ev = (o: Partial<KeyboardEvent> & { target?: unknown }) => ({ key: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null, ...o }) as unknown as KeyboardEvent;
  it("opens on Cmd+K and Ctrl+K, even in a text field", () => {
    expect(isPaletteKey(ev({ key: "k", metaKey: true }))).toBe(true);
    expect(isPaletteKey(ev({ key: "K", ctrlKey: true }))).toBe(true);
    expect(isPaletteKey(ev({ key: "k" }))).toBe(false);
    expect(isPaletteKey(ev({ key: "k", metaKey: true, altKey: true }))).toBe(false);
  });
  it("treats inputs, text areas, selects and editable regions as typing", () => {
    expect(isEditable({ tagName: "INPUT" } as unknown as EventTarget)).toBe(true);
    expect(isEditable({ tagName: "TEXTAREA" } as unknown as EventTarget)).toBe(true);
    expect(isEditable({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditable({ tagName: "BUTTON" } as unknown as EventTarget)).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
  it("maps the second key of a g chord to a page", () => {
    expect(chordTarget("t")).toBe("/");
    expect(chordTarget("i")).toBe("/intake");
    expect(chordTarget("w")).toBe("/work");
    expect(chordTarget("p")).toBe("/people");
    expect(chordTarget("s")).toBe("/settings");
    expect(chordTarget("x")).toBeNull();
  });
});
