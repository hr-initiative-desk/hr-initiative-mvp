"use client";

// The Undo toast: shown after a reversible change (a move, a seal). It sits at the bottom where the hand already is,
// lives 10 seconds, and pauses while hovered or focused so nobody loses the button mid-reach (pattern from Talent
// Brand Studio's Toasts). Undo appends an "undo" event; history keeps both steps. Moves and seals happen on the board,
// not in the modal drawer, so the toast is never under the drawer's inert backdrop; a drawer action would need a popover.
import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import type { Back } from "@/components/desk/DeskProvider";
import type { ItemEvent } from "@/lib/data/types";
import { toast } from "@/ui/copy/toast";
import { DrawnCheck } from "@/ui/kit";

const LIFETIME_MS = 10_000;

export default function UndoToast() {
  const desk = useDesk();
  const n = desk.notice;
  // Keyed by event, so a new change starts a fresh timer and a toast that vanished under the pointer cannot stay paused.
  if (n?.undo) return <Toast key={n.undo.id} text={n.text} ev={n.undo} ok={n.tone === "ok"} />;
  // Any other one-click reversal (a reject, a skipped meeting, a clear) uses the same toast with its own put-back.
  return n?.back ? <Toast key={n.back.id} text={n.text} back={n.back} ok={n.tone === "ok"} /> : null;
}

function Toast({ text, ev, back, ok }: { text: string; ev?: ItemEvent; back?: Back; ok?: boolean }) {
  const desk = useDesk();
  const [paused, setPaused] = useState(false);
  const say = useRef(desk.say);
  useEffect(() => { say.current = desk.say; });

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => say.current(null), LIFETIME_MS);
    return () => clearTimeout(t);
  }, [paused]);

  const lock = ev ? `i:${ev.itemId}` : back?.lock;
  const busy = lock ? desk.pending.has(lock) : false;
  const run = () => {
    if (ev) { void desk.undo(ev); return; }
    if (!back) return;
    // The put-back answers with its own notice; clear this toast first so Undo cannot be pressed twice.
    desk.say(null);
    void back.run();
  };
  return (
    <div
      onPointerEnter={(e) => { if (e.pointerType !== "touch") setPaused(true); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") setPaused(false); }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="toast-in fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-[560px] items-center gap-3 rounded-xl border border-rail-line bg-rail px-4 py-2.5 text-sm text-on-rail shadow-2 lg:left-[240px]"
    >
      {/* A done change gets a check that draws itself in, so the toast reads as "done" before the words do. */}
      {ok ? <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-[#D9B45E] text-rail"><DrawnCheck delay={120} /></span> : null}
      <span className="min-w-0 flex-1">{text}</span>
      <button
        onClick={run}
        disabled={busy}
        aria-label={toast.undoLabel(text)}
        className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9B45E] px-3 font-semibold text-[#D9B45E] transition-colors duration-150 hover:bg-rail-hover active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45"
      >
        <RotateCcw size={15} aria-hidden />{toast.undo}
      </button>
      <button onClick={() => desk.say(null)} aria-label={toast.dismiss} className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-rail-muted transition-colors duration-150 hover:bg-rail-hover hover:text-on-rail active:bg-rail-sel">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
