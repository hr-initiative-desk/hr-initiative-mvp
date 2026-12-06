import { describe, expect, it } from "vitest";
import { suggestProject, suggestTitle, topicOf } from "./suggest";

const onboarding = "Onboarding for the two new hires. Laptop orders go out Monday. Orientation deck needs the new start date. Onboarding checklist owner: Priya.";

describe("topicOf", () => {
  it("finds the topic said most, at least twice", () => {
    expect(topicOf(onboarding)?.topic.key).toBe("onboarding");
    expect(topicOf("We talked about the weather.")).toBeNull();
    expect(topicOf("One policy note.")).toBeNull();
  });
  it("matches the start of words only", () => {
    expect(topicOf("rehire rehire rehire")).toBeNull();
  });
});

describe("suggestProject", () => {
  it("picks an existing project whose name the notes use", () => {
    const s = suggestProject(onboarding, ["Benefits", "Q1 onboarding wave"]);
    expect(s).toMatchObject({ name: "Q1 onboarding wave", existing: true });
  });
  it("matches an existing project by topic even when its name words are rare", () => {
    const s = suggestProject("Open enrollment opens soon. Dental and insurance changes. Benefits fair next week.", ["Benefits", "Hiring"]);
    expect(s).toMatchObject({ name: "Benefits", existing: true });
  });
  it("suggests a generic new project when none fits, never words from the notes", () => {
    const notes = "Handbook refresh. Remote work policy draft. Policy acknowledgements due. Jordan Lee's case."; // a name in the notes
    const s = suggestProject(notes, ["Hiring"]);
    expect(s).toEqual({ name: "Policy updates", existing: false, why: { kind: "new", topic: "policy" } });
    expect(s!.name).not.toMatch(/Jordan|Lee/);
  });
  it("returns null with no clear topic or no notes", () => {
    expect(suggestProject("Quick hello and thanks.", ["Hiring"])).toBeNull();
    expect(suggestProject("   ", ["Hiring"])).toBeNull();
  });
  it("ignores blank and stop-word-only project names", () => {
    expect(suggestProject("team team team plan plan", ["", "Team plan"])).toBeNull();
  });
});

describe("suggestTitle", () => {
  it("names the topic and the day", () => {
    expect(suggestTitle(onboarding, "2026-12-05")).toEqual({ title: "Onboarding check-in, Dec 5", topic: "onboarding" });
  });
  it("falls back to a plain title", () => {
    expect(suggestTitle("Quick hello and thanks.", null)).toEqual({ title: "Team meeting", topic: null });
    expect(suggestTitle("", "2026-12-05")).toBeNull();
  });
});

describe("stems", () => {
  it("counts whole-word stems only as whole words", () => {
    expect(topicOf("Two reqs open, one req closing.")?.topic.key).toBe("hiring");
    expect(topicOf("require require require")).toBeNull();
  });
  it("does not read 'of course' as training", () => {
    expect(topicOf("Of course, of course, of course.")).toBeNull();
  });
  it("counts back-to-back mentions", () => {
    expect(topicOf("onboard onboard")?.hits).toBe(2);
  });
});
