"use client";

// The playable desk: the visitor sets the AI help level and presses a sentence in made up notes, and the page shows
// what the desk would do with it. The rules live in lib/welcome/play.ts and are tested there: only the routine,
// complete card may land by itself, only at Auto, and only after a hold with Stop. Nothing here touches the real desk.
import { useEffect, useState } from "react";
import { Sprig } from "@/components/desk/Sprig";
import { HOLD_SECONDS, LEVELS, START, approve, counts, land, press, sprigLine, startsHold, stop, turn, type Level, type Play, type Which } from "@/lib/welcome/play";
import { welcome as w } from "@/ui/copy/welcome";
import { useStill } from "./useStill";

const d = w.desk;
const l = w.line;
const quote = (s: string) => `"${s}"`;
const SENTENCES: { which: Which; text: string }[] = [
  { which: "routine", text: l.notes[1] },
  { which: "blank", text: l.notes[2] },
  { which: "sealed", text: l.notes[3] },
];

/** The level, the three cards, and the hold: a one second tick while a card is holding, landing it at zero. */
function useDesk() {
  const [level, setLevel] = useState<Level>("auto");
  const [play, setPlay] = useState<Play>(START);
  const [left, setLeft] = useState(HOLD_SECONDS);
  const holding = play.routine === "holding";
  useEffect(() => {
    if (!holding) return;
    const t = setTimeout(() => { if (left <= 1) setPlay(land); else setLeft(left - 1); }, 1000);
    return () => clearTimeout(t);
  }, [holding, left]);
  // After a press that removes its own button (Stop, Approve), focus moves to the card so the keyboard is not dropped.
  const toCard = (which: Which) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-testid="welcome-play"] [data-card="${which}"]`)?.focus());
  return {
    level, play, left,
    setLevel: (to: Level) => { setLevel(to); setPlay((p) => turn(p, to)); },
    press: (which: Which) => {
      if (play[which] !== "none") return;
      if (startsHold(play, which, level)) setLeft(HOLD_SECONDS);
      setPlay((p) => press(p, which, level));
    },
    approve: (which: Which) => { setPlay((p) => approve(p, which)); toCard(which); },
    stop: () => { setPlay(stop); toCard("routine"); },
    reset: () => setPlay(START),
  };
}

export function Playable() {
  const desk = useDesk();
  const still = useStill();
  const { level, play } = desk;
  const n = counts(play);
  const said = d.sprig[sprigLine(play, level)];
  const nothing = play.routine === "none" && play.blank === "none" && play.sealed === "none";
  return (
    <div className={`wl-lv-${level}`} data-testid="welcome-play">
      <div className="wl-con wl-dark">
        <div className="wl-bar">
          <div className="wl-dial" role="group" aria-label={d.dialLabel}>
            {LEVELS.map((lv) => <button key={lv} type="button" aria-pressed={lv === level} onClick={() => desk.setLevel(lv)}>{d.levels[lv]}</button>)}
          </div>
          <p key={level} className="wl-lvsay">{d.says[level]}{level === "auto" ? <> <b>{d.mistakes}</b></> : null}</p>
        </div>
        <div className="wl-play">
          <div className="wl-notes">
            <p className="wl-lab">{d.notesHead}</p>
            <p className="wl-plain">{l.notes[0]}</p>
            {SENTENCES.map((s, i) => {
              const used = play[s.which] !== "none";
              return (
                <button key={s.which} type="button" className={`wl-sen ${s.which === "sealed" ? "wl-sen-sealed" : ""}`} aria-disabled={used || undefined} aria-label={d.press(i + 1, s.text)} onClick={() => desk.press(s.which)}>
                  <i aria-hidden>{i + 1}</i>{s.text}
                </button>
              );
            })}
            <p className="wl-plain" style={{ marginBottom: 0 }}>{l.notes[4]}</p>
          </div>
          <div>
            <p className="wl-lab">{d.outHead}</p>
            {nothing ? <p className="wl-empty">{d.empty}</p> : null}
            {play.routine !== "none" ? (
              <div className={`wl-k ${play.routine === "approved" ? "wl-k-done" : ""}`} data-card="routine" data-state={play.routine} tabIndex={-1}>
                <div className="wl-kt">{l.cards.routine.title}
                  {play.routine === "proposed" ? <span className="wl-kstate wl-state-pr">{w.proposed}</span> : null}
                  {play.routine === "holding" ? <span className="wl-kstate wl-state-hd">{l.holding}</span> : null}
                  {play.routine === "approved" ? <span className="wl-kstate wl-state-ok">{w.approved}</span> : null}
                </div>
                <div className="wl-kq">{quote(l.notes[1])}</div>
                <div className="wl-km">
                  <span className="wl-tag">{l.cards.routine.owner}</span><span className="wl-tag">{l.cards.routine.due}</span>
                  {play.routine === "holding" ? (
                    <>
                      <span className="wl-hold"><svg viewBox="0 0 28 28" aria-hidden><circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="11" /></svg>{d.holdLeft(desk.left)}</span>
                      <button type="button" className="wl-go wl-go-stop" onClick={desk.stop}>{l.stop}</button>
                    </>
                  ) : null}
                  {play.routine === "proposed" ? <button type="button" className="wl-go" onClick={() => desk.approve("routine")}>{w.approve}</button> : null}
                  {play.routine === "approved" ? <span className="wl-after">{d.landed}</span> : null}
                </div>
              </div>
            ) : null}
            {play.blank !== "none" ? (
              <div className={`wl-k ${play.blank === "approved" ? "wl-k-done" : ""}`} data-card="blank" data-state={play.blank} tabIndex={-1}>
                <div className="wl-kt">{l.cards.blank.title}
                  {play.blank === "approved" ? <span className="wl-kstate wl-state-ok">{w.approved}</span> : <span className="wl-kstate wl-state-wt">{l.waits}</span>}
                </div>
                <div className="wl-kq">{quote(l.notes[2])}</div>
                <div className="wl-km">
                  {play.blank === "approved"
                    ? <><span className="wl-tag wl-tag-fill">{l.cards.blank.fixed}</span><span className="wl-after">{d.onBoard}</span></>
                    : <><span className="wl-tag wl-tag-flag">{l.cards.blank.flag}</span><button type="button" className="wl-go" onClick={() => desk.approve("blank")}>{d.setOwner}</button></>}
                </div>
              </div>
            ) : null}
            {play.sealed !== "none" ? (
              <div className="wl-k wl-k-sealed" data-card="sealed" data-state={play.sealed} tabIndex={-1}>
                <div className="wl-kt">{l.cards.sealed.title}<span className="wl-kstate wl-state-se">{w.sealed}</span></div>
                <div className="wl-kq">{quote(l.notes[3])}</div>
                <div className="wl-km">
                  <span>{d.sealedWhy}</span>
                  {play.sealed === "approved" ? <span className="wl-after">{d.sealedDone}</span> : <button type="button" className="wl-go" onClick={() => desk.approve("sealed")}>{d.keepSealed}</button>}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <div className="wl-foot">
          <p className="wl-says" aria-live="polite"><Sprig size={44} mood={play.routine === "holding" ? "talking" : "idle"} still={still} /><span>{said}</span></p>
          <span className="wl-cnt"><b data-count="board">{n.board}</b>{d.counts.board}</span>
          <span className="wl-cnt"><b data-count="waiting">{n.waiting}</b>{d.counts.waiting}</span>
          <span className="wl-cnt"><b data-count="sealed">{n.sealed}</b>{d.counts.sealed}</span>
          <button type="button" className="wl-again" onClick={desk.reset}>{d.again}</button>
        </div>
      </div>

      <h3 className="mb-3 mt-8 text-lg font-bold text-ink">{d.tableTitle}</h3>
      <div className="wl-tb">
        <div className="wl-tr">{d.rows[0]}<span key={level} className={`wl-fix wl-fix-live ${level === "auto" ? "wl-fix-auto" : ""}`} data-testid="welcome-stated-at">{d.statedAt[level]}</span></div>
        <div className="wl-tr">{d.rows[1]}<span key={level} className={`wl-fix wl-fix-live ${level === "fill" ? "wl-fix-fill" : level === "auto" ? "wl-fix-auto" : ""}`} data-testid="welcome-filled-at">{d.filledAt[level]}</span></div>
        <div className="wl-tr">{d.rows[2]}<span className="wl-fix">{d.always}</span></div>
        <div className="wl-tr">{d.rows[3]}<span className="wl-fix wl-fix-sealed">{d.always}</span></div>
        <div className="wl-tr">{d.rows[4]}<span className="wl-fix wl-fix-sealed">{d.always}</span></div>
      </div>
    </div>
  );
}
