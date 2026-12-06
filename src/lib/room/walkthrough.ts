// The live room walkthrough: a scripted, two-screen replay of how the room works for two signed-in people. It is not a recording.
// Judges and guests cannot sign in twice, so this shows what each person sees, beat by beat. Every person here is fictional (the
// demo cast in src/lib/demo/script.ts). Each beat changes the scene a little; the scene at any beat is every change up to it.
import { walkthrough as w } from "@/ui/copy/roomInvite";

export type Who = "a" | "b";
export type WLine = { who: Who; text: string };
export type WCard = { title: string; owner: string; due: string; state: "waiting" | "board" };
export type Screen = { page: "room" | "work"; joined: boolean; invite: boolean; menu: boolean; speaking: boolean; boardNew: boolean };
export type Scene = { a: Screen; b: Screen; people: Who[]; lines: WLine[]; cards: WCard[] };
type Change = { a?: Partial<Screen>; b?: Partial<Screen>; people?: Who[]; line?: WLine; cards?: WCard[] };
export type Beat = { ms: number; caption: string; change: Change };

const card = (i: 0 | 1, state: WCard["state"]): WCard => ({ ...w.cards[i], state });

export const BEATS: Beat[] = [
  { ms: 4500, caption: w.captions[0], change: { a: { page: "room", joined: true }, people: ["a"] } },
  { ms: 4000, caption: w.captions[1], change: { a: { menu: true } } },
  { ms: 5000, caption: w.captions[2], change: { a: { menu: false }, b: { invite: true } } },
  { ms: 4500, caption: w.captions[3], change: { b: { invite: false, page: "room", joined: true }, people: ["a", "b"] } },
  { ms: 5000, caption: w.captions[4], change: { a: { speaking: true }, line: { who: "a", text: w.lines[0] } } },
  { ms: 5000, caption: w.captions[5], change: { a: { speaking: false }, b: { speaking: true }, line: { who: "b", text: w.lines[1] } } },
  { ms: 5500, caption: w.captions[6], change: { b: { speaking: false }, cards: [card(0, "waiting"), card(1, "waiting")] } },
  { ms: 5000, caption: w.captions[7], change: { cards: [card(0, "board"), card(1, "board")] } },
  { ms: 6000, caption: w.captions[8], change: { a: { joined: false, page: "work", boardNew: true }, b: { joined: false, page: "work", boardNew: true }, people: [] } },
];

const START: Scene = {
  a: { page: "work", joined: false, invite: false, menu: false, speaking: false, boardNew: false },
  b: { page: "work", joined: false, invite: false, menu: false, speaking: false, boardNew: false },
  people: [], lines: [], cards: [],
};

/** The scene once beats 0..i have played. Out of range clamps. */
export function sceneAt(i: number, beats: Beat[] = BEATS): Scene {
  const end = Math.max(-1, Math.min(i, beats.length - 1));
  let s: Scene = { ...START, a: { ...START.a }, b: { ...START.b } };
  for (let k = 0; k <= end; k++) {
    const c = beats[k].change;
    s = {
      a: { ...s.a, ...c.a },
      b: { ...s.b, ...c.b },
      people: c.people ?? s.people,
      lines: c.line ? [...s.lines, c.line] : s.lines,
      cards: c.cards ?? s.cards,
    };
  }
  return s;
}

export const totalMs = (beats: Beat[] = BEATS) => beats.reduce((n, b) => n + b.ms, 0);

/** Milliseconds played before beat i starts. */
export const startOf = (i: number, beats: Beat[] = BEATS) => beats.slice(0, Math.max(0, i)).reduce((n, b) => n + b.ms, 0);

/** m:ss for the time readout. */
export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
