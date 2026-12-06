"use client";

// The live room walkthrough (Mo, Dec 6): a play button with a two-screen replay under it, so judges and guests, who cannot sign in
// as two people, still see how the room works between two signed-in teammates. It is scripted from src/lib/room/walkthrough.ts and
// drawn with the app's own pieces, so it always matches the real room. Captions carry every step in words; Pause, Back and Next let
// anyone go at their own pace, and with reduced motion it does not animate, it only changes.
import { useEffect, useRef, useState } from "react";
import { Bell, Check, ChevronLeft, ChevronRight, Mic, Pause, Play, RotateCcw, Send, UserPlus, X } from "lucide-react";
import { Button, Chip } from "@/ui/kit";
import { BEATS, clock, sceneAt, startOf, totalMs, type Scene, type Screen, type Who } from "@/lib/room/walkthrough";
import { walkthrough as w } from "@/ui/copy/roomInvite";

const TICK = 100;
const TOTAL = totalMs();
const beatAt = (t: number) => { let i = 0; while (i < BEATS.length - 1 && t >= startOf(i + 1)) i++; return i; };

export default function RoomWalkthrough() {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const playRef = useRef<HTMLButtonElement>(null);

  const running = playing && t < TOTAL;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setT((x) => Math.min(TOTAL, x + TICK)), TICK);
    return () => clearInterval(id);
  }, [running]);
  // Focus follows the switch: into the controls on open, back to Play on close, so a keyboard user never lands on the page body.
  const opened = useRef(false);
  useEffect(() => { if (open) { opened.current = true; document.querySelector<HTMLButtonElement>('[data-testid="walk-toggle"]')?.focus(); } else if (opened.current) playRef.current?.focus(); }, [open]);

  const beat = beatAt(Math.min(t, TOTAL - 1));
  const scene = sceneAt(beat);
  const go = (i: number) => (setPlaying(false), setT(startOf(Math.max(0, Math.min(BEATS.length - 1, i)))));
  const done = t >= TOTAL;

  if (!open) {
    return (
      <section aria-labelledby="walk-title" data-testid="room-walkthrough" className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
        <button
          ref={playRef}
          onClick={() => { setOpen(true); setT(0); setPlaying(true); }}
          aria-label={w.play}
          data-testid="walk-play"
          className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-surface transition-colors duration-150 hover:bg-laurel-ink active:bg-ink/80"
        >
          <Play size={24} aria-hidden className="translate-x-0.5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="walk-title" className="text-[17px] font-bold text-ink">{w.title}</h2>
          <p className="mt-0.5 text-sm text-muted">{w.body}</p>
        </div>
        <Chip tone="laurel">{clock(TOTAL)}</Chip>
      </section>
    );
  }

  return (
    <section aria-labelledby="walk-title" data-testid="room-walkthrough" data-beat={beat} className="mx-auto w-full max-w-[1400px] min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="walk-title" className="text-[17px] font-bold text-ink">{w.title}</h2>
        <span className="flex items-center gap-2">
          <Chip tone="warn">{w.label}</Chip>
          <Button variant="icon" size="sm" icon={X} aria-label={w.close} onClick={() => { setPlaying(false); setOpen(false); }} />
        </span>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2" aria-hidden="true">
        <Pane who="a" scene={scene} />
        <Pane who="b" scene={scene} />
      </div>

      <p className="mt-3 min-h-12 rounded-lg border border-line bg-stone px-3 py-2 text-[15px] text-ink" aria-live="polite" data-testid="walk-caption">
        <span className="mr-2 text-xs font-semibold text-muted">{w.step(beat + 1, BEATS.length)}</span>{BEATS[beat].caption}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* One button that changes its words, so focus stays put when the walkthrough ends. */}
        <Button variant="primary" icon={done ? RotateCcw : running ? Pause : Play} onClick={() => { if (done) { setT(0); setPlaying(true); } else setPlaying(!running); }} data-testid="walk-toggle">{done ? w.restart : running ? w.pause : w.resume}</Button>
        <Button variant="icon" icon={ChevronLeft} aria-label={w.prev} disabled={beat === 0} onClick={() => go(beat - 1)} />
        <Button variant="icon" icon={ChevronRight} aria-label={w.next} disabled={beat === BEATS.length - 1} onClick={() => go(beat + 1)} data-testid="walk-next" />
        {/* The bar is a picture of the time; the caption and the step count carry the same thing in words. */}
        <div className="relative h-2 min-w-32 flex-1 overflow-hidden rounded-full bg-stone-2" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-full bg-laurel" style={{ width: `${Math.min(100, (t / TOTAL) * 100)}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted">{clock(t)} / {clock(TOTAL)}</span>
      </div>
    </section>
  );
}

const fade = "motion-safe:animate-[fadein_400ms_ease-out]";

function Pane({ who, scene }: { who: Who; scene: Scene }) {
  const me = w[who];
  const s: Screen = scene[who];
  return (
    <div data-pane={who} className="relative min-h-[300px] overflow-hidden rounded-xl border border-line-strong bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-stone px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-surface">{me.first[0]}</span>{me.screen}
        </span>
        <span className="text-xs text-muted">{w.page[s.page]}</span>
      </div>
      <div className="p-3">{s.page === "room" ? <RoomView who={who} s={s} scene={scene} /> : <WorkView s={s} scene={scene} />}</div>

      {s.menu ? (
        <div className={`absolute left-3 top-24 z-10 w-56 rounded-lg border border-line-strong bg-raised p-2 shadow-2 ${fade}`}>
          <p className="px-1 text-xs font-semibold text-muted">{w.inviteMenu}</p>
          {[w.b.name, ...w.menuOthers].map((n, i) => (
            <p key={n} className={`mt-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${i === 0 ? "bg-laurel-soft text-laurel-ink" : "text-ink"}`}>
              <span className={`grid size-4 place-items-center rounded border ${i === 0 ? "border-laurel bg-laurel text-surface" : "border-line-strong"}`}>{i === 0 ? <Check size={12} /> : null}</span>{n}
            </p>
          ))}
          <p className="mt-2 flex items-center justify-center gap-1.5 rounded-md bg-ink px-2 py-1.5 text-sm font-semibold text-surface"><Send size={14} />{w.inviteMenu}</p>
        </div>
      ) : null}

      {s.invite ? (
        <div className={`absolute inset-x-3 bottom-3 z-10 rounded-xl border border-rail-line bg-rail p-3 text-sm text-on-rail shadow-2 ${fade}`}>
          <p className="flex items-center gap-2 font-semibold"><Bell size={16} className="text-[#D9B45E]" />{w.inviteFrom(w.a.first)}</p>
          <div className="mt-2 flex gap-2">
            <span className="rounded-lg border border-[#D9B45E] px-3 py-1 font-semibold text-[#D9B45E]">{w.join}</span>
            <span className="rounded-lg border border-[#3A3D44] px-3 py-1 text-on-rail-muted">{w.later}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RoomView({ who, s, scene }: { who: Who; s: Screen; scene: Scene }) {
  return (
    <div className="grid gap-3">
      <div>
        <p className="flex items-center justify-between text-xs font-semibold text-muted">{w.people} <span className="flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 font-normal"><UserPlus size={12} />{w.inviteMenu}</span></p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {scene.people.length ? scene.people.map((p) => {
            const talking = scene[p].speaking;
            return (
              <span key={p} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-sm ${talking ? "border-laurel bg-laurel-soft" : "border-line bg-stone"} ${fade}`}>
                <Mic size={13} className="text-ok" />{w[p].first}{p === who ? <span className="text-xs text-muted">({w.you})</span> : null}
                {talking ? <span className="text-xs font-semibold text-laurel-ink">{w.speaking}</span> : null}
              </span>
            );
          }) : <span className="text-sm text-muted">{w.nobody}</span>}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-muted">{w.notes}</p>
        <ol className="mt-1.5 grid gap-1.5">
          {s.joined && scene.lines.length ? scene.lines.map((l, i) => (
            <li key={i} className={`rounded-lg border px-2.5 py-1.5 text-[13px] ${l.who === who ? "border-laurel/40 bg-laurel-soft/40" : "border-line bg-stone"} ${fade}`}>
              <span className="font-semibold text-ink">{w[l.who].first}</span> <span className="text-ink">{l.text}</span>
            </li>
          )) : <li className="rounded-lg border border-dashed border-line-strong px-2.5 py-1.5 text-[13px] text-muted">{w.noNotes}</li>}
        </ol>
      </div>
      {scene.cards.length ? (
        <div>
          <p className="text-xs font-semibold text-muted">{w.cardsTitle}</p>
          <div className="mt-1.5 grid gap-1.5">{scene.cards.map((c) => <MiniCard key={c.title} c={c} approver={who === "a"} />)}</div>
        </div>
      ) : null}
    </div>
  );
}

function MiniCard({ c, approver, fresh }: { c: Scene["cards"][number]; approver?: boolean; fresh?: boolean }) {
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 text-[13px] ${fresh ? "border-laurel bg-laurel-soft" : "border-line bg-raised"} ${fade}`}>
      <p className="font-semibold text-ink">{c.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted">
        {c.owner} · {c.due}
        {fresh ? <span className="font-semibold text-laurel-ink">{w.boardNew}</span>
          : c.state === "board" ? <span className="flex items-center gap-1 font-semibold text-ok"><Check size={12} />{w.onBoard}</span>
          : <><span className="font-semibold text-warn">{w.waiting}</span>{approver ? <span className="rounded border border-ink px-1.5 text-ink">{w.approve}</span> : null}</>}
      </p>
    </div>
  );
}

function WorkView({ s, scene }: { s: Screen; scene: Scene }) {
  const cols = w.columns;
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {cols.map((col, i) => (
        <div key={col} className={`min-w-0 rounded-lg border border-line bg-stone p-2 ${i > 0 ? "hidden sm:block" : ""}`}>
          <p className="text-xs font-semibold text-muted">{col}</p>
          <div className="mt-1.5 grid gap-1.5">
            {i === 0 && s.boardNew ? scene.cards.map((c) => <MiniCard key={c.title} c={c} fresh />) : null}
            <div className="h-9 rounded-md border border-line bg-raised" />
            {i < 2 ? <div className="h-9 rounded-md border border-line bg-raised" /> : null}
          </div>
        </div>
      ))}
      <p className="text-xs text-muted sm:col-span-3">{s.boardNew ? w.boardNew : w.boardIdle}</p>
    </div>
  );
}
