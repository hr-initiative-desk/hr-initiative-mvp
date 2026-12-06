import { describe, expect, it } from "vitest";
import { isNotPerson, nameInNotes, resolveName } from "./people";

const ROSTER = ["Mohales Deis", "Ricky Garrard", "Jasmine Ito", "Chidi Okonkwo", "Theodore Lam", "Sam Okafor", "Sam Lee"];

describe("who can own a card", () => {
  it("never a tool, an AI or a team", () => {
    for (const n of ["Claude", "Code", "Claude Code", "ChatGPT", "Copilot", "the agent", "Zoom", "Payroll", "Legal", "IT", "HR team", "the team", "Team", "everyone"]) expect(isNotPerson(n), n).toBe(true);
    for (const n of ["Ricky", "Mo", "Dana Reyes", "Claudia", "Codey Barnes"]) expect(isNotPerson(n), n).toBe(false);
  });
  it("matches how people say names: full, first, last, short form", () => {
    expect(resolveName("Ricky Garrard", ROSTER)).toBe("Ricky Garrard");
    expect(resolveName("Ricky", ROSTER)).toBe("Ricky Garrard");
    expect(resolveName("Okonkwo", ROSTER)).toBe("Chidi Okonkwo");
    expect(resolveName("Mo", ROSTER)).toBeNull(); // two letters: only when the notes say "Mo will"
    expect(resolveName("Mo", ROSTER, { two: true })).toBe("Mohales Deis");
    expect(resolveName("Jas", ROSTER, { shortForms: false })).toBeNull();
    expect(resolveName("Jas", ROSTER)).toBe("Jasmine Ito");
    expect(resolveName("Theo", ROSTER)).toBe("Theodore Lam");
  });
  it("gives no one when two people fit, or the word only looks like a name", () => {
    expect(resolveName("Sam", ROSTER)).toBeNull();
    expect(resolveName("The", ROSTER)).toBeNull();
    expect(resolveName("Claude", [...ROSTER, "Claude"])).toBeNull();
    expect(resolveName("Nobody", ROSTER)).toBeNull();
    expect(resolveName("Priya", ROSTER)).toBeNull();
  });
  it("grounds a roster name on the short form the notes used", () => {
    expect(nameInNotes("Mohales Deis", "Mo will review PRs and merge.", ROSTER)).toBe(true);
    expect(nameInNotes("Mohales Deis", "Moving the review to Monday.", ROSTER)).toBe(false);
    expect(nameInNotes("Ricky Garrard", "Someone will record the video.", ROSTER)).toBe(false);
    expect(nameInNotes("Claude", "Claude will fix it.", ROSTER)).toBe(false);
  });
  it("review finding: an all-caps word or a word far from the item grounds no one", () => {
    const roster = ["Tara Singh", "Janet Ruiz", "Mark Chen"];
    const notes = "Mark the handbook as final. Grant access for the TA pipeline. Someone will update the benefits page.";
    expect(nameInNotes("Tara Singh", notes, roster, "Someone will update the benefits page.")).toBe(false);
    expect(nameInNotes("Janet Ruiz", "laptops for Jan starts", roster)).toBe(false); // "Jan" is not said as a doer... and short forms need three letters
    expect(nameInNotes("Mohales Deis", "Mo will merge. Mo's laptop.", ["Mohales Deis"], "Mo will merge.")).toBe(true);
  });
});
