// The rules behind the two demos on /welcome: the playable desk (press a sentence, see what each AI help level does)
// and the looping line. Pure, so the promise the page makes is tested: at no level does blank or sealed work land
// by itself. Nothing here reads the real desk; the page is a picture of the rules, with made up notes.

export type Level = "suggest" | "fill" | "auto";
export type Which = "routine" | "blank" | "sealed";
export type CardState = "none" | "proposed" | "holding" | "approved";
export type Play = Record<Which, CardState>;

export const LEVELS: Level[] = ["suggest", "fill", "auto"];
export const START: Play = { routine: "none", blank: "none", sealed: "none" };
/** The hold before a routine card lands at Auto, in seconds. Matches the desk (approval heat map, D-006). */
export const HOLD_SECONDS = 8;

/** A sentence was pressed. Only the routine, complete card may start landing by itself, and only at Auto. */
export function press(p: Play, which: Which, level: Level): Play {
  if (p[which] !== "none") return p;
  return { ...p, [which]: which === "routine" && level === "auto" ? "holding" : "proposed" };
}

/** A person said yes. */
export function approve(p: Play, which: Which): Play {
  return p[which] === "proposed" || p[which] === "holding" ? { ...p, [which]: "approved" } : p;
}

/** Stop pressed during the hold: the card goes back to waiting for a yes. */
export function stop(p: Play): Play {
  return p.routine === "holding" ? { ...p, routine: "proposed" } : p;
}

/** The dial moved. Leaving Auto cancels a hold, as on the desk: the card goes back to waiting for a yes. */
export function turn(p: Play, to: Level): Play {
  return to === "auto" ? p : stop(p);
}

/** True when this press would start a hold, so the countdown starts from the top. */
export function startsHold(p: Play, which: Which, level: Level): boolean {
  return which === "routine" && level === "auto" && p.routine === "none";
}

/** The hold ran out with no Stop. */
export function land(p: Play): Play {
  return p.routine === "holding" ? { ...p, routine: "approved" } : p;
}

export function counts(p: Play): { board: number; waiting: number; sealed: number } {
  const waits = (s: CardState) => (s === "proposed" || s === "holding" ? 1 : 0);
  return {
    // A sealed card that was approved stays in the sealed lane, so it is never counted on the shared board.
    board: (p.routine === "approved" ? 1 : 0) + (p.blank === "approved" ? 1 : 0),
    waiting: waits(p.routine) + waits(p.blank) + waits(p.sealed),
    sealed: p.sealed === "none" ? 0 : 1,
  };
}

export type SprigLine = "start" | "holding" | "sealed" | "blank" | "suggest" | "filled" | "done";

/** What Sprig says under the playable desk: the most pressing thing first. */
export function sprigLine(p: Play, level: Level): SprigLine {
  if (p.routine === "holding") return "holding";
  if (p.sealed === "proposed") return "sealed";
  if (p.blank === "proposed") return "blank";
  if (p.routine === "proposed") return level === "suggest" ? "suggest" : "filled";
  if (p.routine === "approved" || p.blank === "approved" || p.sealed === "approved") return "done";
  return "start";
}

/** The looping line: seven steps, how long each holds, and the classes the stylesheet reads. */
export const LINE_MS = [2800, 2800, 2600, 2800, 4400, 3600, 4200] as const;
export const LINE_LAST = LINE_MS.length - 1;

/** "wl-s3 wl-p0 wl-p1 wl-p2 wl-p3": the step it is on, and every step it has passed. */
export function lineClass(step: number): string {
  const s = Math.max(0, Math.min(LINE_LAST, Math.trunc(step)));
  return [`wl-s${s}`, ...Array.from({ length: s + 1 }, (_, i) => `wl-p${i}`)].join(" ");
}
