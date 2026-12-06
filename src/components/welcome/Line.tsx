"use client";

// The line: one made up meeting moving left to right through the desk, as a loop. Notes are read, three cards are
// proposed with their sentences, the one about a person is sealed and stays in a lane that never moves, the routine
// one lands at Auto after its hold, and the one with a blank owner waits for a person. The picture is decoration
// (aria-hidden) with a plain description beside it; the step buttons and Pause under it are the real controls.
import { useEffect, useState, type CSSProperties } from "react";
import { Lock, Pause, Play } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { LINE_LAST, LINE_MS, lineClass } from "@/lib/welcome/play";
import { welcome as w } from "@/ui/copy/welcome";
import { useHydrated, useStill } from "./useStill";

const l = w.line;
const at = (i: number) => ({ "--i": i }) as CSSProperties;
const quote = (s: string) => `"${s}"`;

/** The step shown, and whether it is advancing by itself. Reduced motion shows the finished board and never loops.
 *  Picking a step pauses the loop, so the step stays put until Play. */
function useLine() {
  const still = useStill();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(false);
  const [wanted, setWanted] = useState(true);
  // The server and the first paint show step 0, so nothing slides backwards when the page comes alive.
  const live = useHydrated();
  const playing = wanted && !still;
  const shown = live && still && !picked ? LINE_LAST : step;
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep((s) => (s >= LINE_LAST ? 0 : s + 1)), LINE_MS[step]);
    return () => clearTimeout(t);
  }, [playing, step]);
  return { step: shown, playing, still, go: (n: number) => { setPicked(true); setWanted(false); setStep(n); }, toggle: () => setWanted((p) => !p) };
}

export function Line() {
  const { step, playing, still, go, toggle } = useLine();
  const c = l.cards;
  return (
    <div className={lineClass(step)} data-testid="welcome-line" data-step={step}>
      <p className="sr-only">{l.describe}</p>
      <div className="wl-stage wl-dark" aria-hidden>
        <div className="wl-track">
          <div className="wl-st wl-st0" style={at(0)}>
            <div className="wl-sth">{l.notesHead}<small>{l.notesSub}</small></div>
            <div className="wl-paper">
              <b>{w.notesTitle}</b>
              <p>{l.notes[0]}</p>
              <p><span className="wl-ln">{l.notes[1]}</span></p>
              <p><span className="wl-ln wl-ln2">{l.notes[2]}</span></p>
              <p><span className="wl-ln wl-ln3 wl-ln-sealed">{l.notes[3]}</span></p>
              <p>{l.notes[4]}</p>
            </div>
          </div>
          <div className="wl-st wl-st1" style={at(1)}>
            <div className="wl-sth">{l.proposedHead}<small>{l.proposedSub}</small></div>
            <div className="wl-slot" style={{ top: 52 }} /><div className="wl-slot" style={{ top: 160 }} /><div className="wl-slot" style={{ top: 268 }} />
          </div>
          <div className="wl-st wl-st2" style={at(2)}>
            <div className="wl-sth">{l.gateHead}<small>{l.gateSub}</small></div>
            <div className="wl-dialpic"><span>{w.desk.levels.suggest}</span><span>{w.desk.levels.fill}</span><span>{w.desk.levels.auto}</span></div>
            <div className="wl-warn">{l.warn}</div>
            <div className="wl-slot" style={{ top: 118 }} />
            <div className="wl-gate wl-gate4">
              <svg className="wl-ring" viewBox="0 0 52 52"><circle cx="26" cy="26" r="21" /><circle cx="26" cy="26" r="21" /></svg>
              <span>{l.hold}</span><span className="wl-fake wl-fake-stop">{l.stop}</span>
            </div>
            <div className="wl-gate wl-gate5">
              <span>{l.blankWaits}</span>
              <span className="wl-fake wl-fake-yes">{w.approve}
                <svg className="wl-ptr" viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-2 6z" fill="#fff" stroke="#16181c" strokeWidth="1.5" strokeLinejoin="round" /></svg>
              </span>
            </div>
            <div className="wl-sp">
              <div className="wl-bub wl-bub4">{l.sprigAuto}</div><div className="wl-bub wl-bub5">{l.sprigYours}</div>
              <Sprig size={64} mood={step === 4 || step === 5 ? "talking" : "idle"} still={still} />
            </div>
          </div>
          <div className="wl-st wl-st3" style={at(3)}>
            <div className="wl-sth">{l.boardHead}<small>{l.onBoard.map((t, i) => <span key={t} className={`wl-n wl-n${i}`}>{t}</span>)}</small></div>
            <div className="wl-slot" style={{ top: 52 }} /><div className="wl-slot" style={{ top: 160 }} />
          </div>

          <div className="wl-card wl-ca">
            <div className="wl-ct">{c.routine.title}</div><div className="wl-cq">{quote(l.notes[1])}</div>
            <div className="wl-cm"><span className="wl-tag">{c.routine.owner}</span><span className="wl-tag">{c.routine.due}</span>
              <span className="wl-state wl-state-pr">{w.proposed}</span><span className="wl-state wl-state-hd">{l.holding}</span><span className="wl-state wl-state-ok">{w.approved}</span></div>
          </div>
          <div className="wl-card wl-cb">
            <div className="wl-ct">{c.blank.title}</div><div className="wl-cq">{quote(l.notes[2])}</div>
            <div className="wl-cm"><span className="wl-tag wl-tag-flag">{c.blank.flag}</span><span className="wl-tag wl-tag-you">{c.blank.fixed}</span>
              <span className="wl-state wl-state-pr">{w.proposed}</span><span className="wl-state wl-state-wt">{l.waits}</span><span className="wl-state wl-state-ok">{w.approved}</span></div>
          </div>
          <div className="wl-card wl-cc">
            <div className="wl-ct">{c.sealed.title}</div><div className="wl-cq">{quote(l.notes[3])}</div>
            <div className="wl-cm"><span className="wl-tag">{c.sealed.owner}</span>
              <span className="wl-state wl-state-pr">{w.proposed}</span><span className="wl-state wl-state-se">{w.sealed}</span></div>
          </div>
        </div>
        <div className="wl-lane"><b><Lock size={14} />{l.lane}</b><span>{l.laneNote}</span></div>
      </div>
      <div className="wl-rail">
        {l.steps.map((name, i) => (
          <button key={name} type="button" className="wl-dot" aria-current={i === step ? "step" : undefined} aria-label={l.stepLabel(name)} onClick={() => go(i)}>{name}</button>
        ))}
        {still ? null : (
          <button type="button" className="wl-dot wl-dot-play" onClick={toggle}>
            {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{playing ? w.pause : w.play}
          </button>
        )}
      </div>
    </div>
  );
}
