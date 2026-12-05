import { describe, expect, it } from "vitest";
import { readNote, testRelay } from "./link";

describe("testRelay", () => {
  it("is off unless set", () => { expect(testRelay(undefined)).toBeNull(); expect(testRelay("")).toBeNull(); });
  it("only accepts a localhost WebSocket, so the live site can never use it", () => {
    expect(testRelay("ws://127.0.0.1:7881")).toBe("ws://127.0.0.1:7881/");
    expect(testRelay("ws://localhost:7881")).toBe("ws://localhost:7881/");
    expect(testRelay("wss://relay.example.com")).toBeNull();
    expect(testRelay("ws://localhost.example.com")).toBeNull();
    expect(testRelay("http://localhost:7881")).toBeNull();
    expect(testRelay("not a url")).toBeNull();
  });
});

describe("readNote", () => {
  it("reads a text note and tidies whitespace", () => expect(readNote(JSON.stringify({ text: "  hi\nthere " }))).toBe("hi there"));
  it("drops malformed, empty or non-text notes", () => {
    expect(readNote("{")).toBeNull();
    expect(readNote(JSON.stringify({ text: "   " }))).toBeNull();
    expect(readNote(JSON.stringify({ text: 42 }))).toBeNull();
  });
  it("caps a long note", () => expect(readNote(JSON.stringify({ text: "a".repeat(5000) }))?.length).toBe(2000));
});
