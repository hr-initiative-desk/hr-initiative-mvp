// Every text and state pair the desk paints meets WCAG 2.2 AA in light and dark. Reads the real globals.css, so a later
// edit to a hex value is checked, not a copy of it. Text needs 4.5:1; focus rings, marks and icons need 3:1 (WCAG 1.4.11).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, readTokens, relativeLuminance } from "./contrast";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const at = (s: string) => {
  const i = css.indexOf(s);
  if (i < 0) throw new Error(`globals.css lost its ${s} block`);
  return i;
};
const lightSrc = css.slice(at(":root {"), at("@media (prefers-color-scheme: dark)"));
const systemDarkSrc = css.slice(at("@media (prefers-color-scheme: dark)"), at(':root[data-mode="dark"]'));
const pickedDarkSrc = css.slice(at(':root[data-mode="dark"]'), at("@theme inline"));
const light = readTokens(lightSrc);
const dark = { ...light, ...readTokens(pickedDarkSrc) };

const TEXT = 4.5;
const UI = 3;
const AREAS = ["ta", "on", "tr", "py", "pd", "er", "ex", "ops", "off"] as const;
const ROLES = ["r", "a", "s", "c", "i"] as const;

// [foreground, background, minimum]. Each pair is one the app paints (found by scanning className strings).
const PAIRS: Array<[string, string, number]> = [
  ...["surface", "raised", "stone", "stone-2"].flatMap((bg): Array<[string, string, number]> => [
    ["ink", bg, TEXT],
    ["ink-body", bg, TEXT],
    ["muted", bg, TEXT],
  ]),
  ["surface", "ink", TEXT],
  ["surface", "laurel", TEXT],
  ["laurel-ink", "raised", TEXT],
  ["laurel-ink", "surface", TEXT],
  ["laurel-ink", "laurel-soft", TEXT],
  ["ink", "laurel-soft", TEXT],
  ["porphyry", "raised", TEXT],
  ["porphyry", "porphyry-soft", TEXT],
  ["ink", "porphyry-soft", TEXT],
  ["ok", "ok-soft", TEXT],
  ["ok", "raised", TEXT],
  ["warn", "warn-soft", TEXT],
  ["warn", "raised", TEXT],
  ["danger", "danger-soft", TEXT],
  ["danger", "raised", TEXT],
  ["on-rail", "rail", TEXT],
  ["on-rail", "rail-2", TEXT],
  ["on-rail", "rail-sel", TEXT],
  ["on-rail-muted", "rail", TEXT],
  ["on-rail-muted", "rail-2", TEXT],
  ...AREAS.map((a): [string, string, number] => [`w-${a}-ink`, `w-${a}`, TEXT]),
  // Non-text: the focus ring (laurel) and workstream marks against what they sit on.
  ["laurel", "surface", UI],
  ["laurel", "raised", UI],
  ...AREAS.map((a): [string, string, number] => [`w-${a}-mark`, "raised", UI]),
  // Accountability roles: the RACI letter chips (ink on tint) and the web's lines (mark on the panel).
  ...ROLES.map((r): [string, string, number] => [`role-${r}-ink`, `role-${r}`, TEXT]),
  ...ROLES.map((r): [string, string, number] => [`role-${r}-mark`, "raised", UI]),
];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("%s mode", (_mode, t) => {
  it.each(PAIRS)("%s on %s reaches %s:1", (fg, bg, min) => {
    expect(t[fg], `--${fg} is defined`).toMatch(/^#/);
    expect(t[bg], `--${bg} is defined`).toMatch(/^#/);
    expect(contrastRatio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(min);
  });
});

it("the system dark block and the picked dark block hold the same colors", () => {
  // Two copies of the dark palette exist (prefers-color-scheme and data-mode="dark"). They must never drift apart.
  expect(readTokens(systemDarkSrc)).toEqual(readTokens(pickedDarkSrc));
});

it("dark mode redefines every color light mode defines", () => {
  expect(Object.keys(readTokens(pickedDarkSrc)).sort()).toEqual(Object.keys(light).sort());
});

it("contrast math matches the WCAG reference points", () => {
  expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  expect(relativeLuminance("#ffffff")).toBe(1);
  expect(() => relativeLuminance("#fff")).toThrow();
});

// The Accessibility menu's color tones (warm, high contrast) sit on top of light and dark. Each must hold the same pairs.
const tone = (name: string, kind: "light" | "dark") => {
  const marker = `/* TONE ${name} ${kind} */`;
  const start = at(marker) + marker.length;
  const next = css.indexOf("/* TONE ", start);
  return readTokens(css.slice(start, next < 0 ? undefined : next));
};
const HIGH = 7;
describe.each([
  ["warm", "light", { ...light, ...tone("warm", "light") }, TEXT],
  ["warm", "dark", { ...dark, ...tone("warm", "dark") }, TEXT],
  ["contrast", "light", { ...light, ...tone("contrast", "light") }, HIGH],
  ["contrast", "dark", { ...dark, ...tone("contrast", "dark") }, HIGH],
] as const)("%s tone, %s", (_n, _k, t, textMin) => {
  it.each(PAIRS)("%s on %s", (fg, bg, min) => {
    // High contrast asks 7:1 (AAA) for text; non-text stays at 3:1.
    expect(contrastRatio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(min === TEXT ? textMin : min);
  });
});

it("the system dark copy of each tone matches the picked dark copy", () => {
  for (const name of ["warm", "contrast"]) {
    const m = `/* TONE ${name} dark */`;
    const block = css.slice(at(m));
    const sys = readTokens(block.slice(0, block.indexOf(':root[data-tone="' + name + '"][data-mode="dark"]')));
    expect(sys).toEqual(tone(name, "dark"));
  }
});
