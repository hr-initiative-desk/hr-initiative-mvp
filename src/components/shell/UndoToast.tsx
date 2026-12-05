"use client";

// The Undo toast: shown after a reversible change (a move, a seal). It sits at the bottom where the hand already is,
// lives 10 seconds, and pauses while hovered or focused so nobody loses the button mid-reach (pattern from Talent
// Brand Studio's Toasts). Undo appends an "undo" event; history keeps both steps. Moves and seals happen on the board,
// not in the modal drawer, so the toast is never under the drawer's inert backdrop; a drawer action would need a popover.
import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import type { ItemEvent } from "@/lib/data/types";
import { toast } from "@/ui/copy/toast";

const LIFETIME_MS = 10_000;

export default function UndoToast() {
  const desk = useDesk();
  const n = desk.notice;
  // Keyed by event, so a new change starts a fresh timer and a toast that vanished under the pointer cannot stay paused.
  return n?.undo ? <Toast key={n.undo.id} text={n.text} ev={n.undo} /> : null;
}

function Toast({ text, ev }: { text: string; ev: ItemEvent }) {
  const desk = useDesk();
  const [paused, setPaused] = useState(false);
  const say = useRef(desk.say);
  useEffect(() => { say.current = desk.say; });

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => say.current(null), LIFETIME_MS);
    return () => clearTimeout(t);
  }, [paused]);

  const busy = desk.pending.has(`i:${ev.itemId}`);
  return (
    <div
      onPointerEnter={(e) => { if (e.pointerType !== "touch") setPaused(true); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") setPaused(false); }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-[560px] items-center gap-3 rounded-xl border border-rail-line bg-rail px-4 py-2.5 text-sm text-on-rail shadow-2 lg:left-[240px]"
    >
      <span className="min-w-0 flex-1">{text}</span>
      <button
        onClick={() => void desk.undo(ev)}
        disabled={busy}
        aria-label={toast.undoLabel(text)}
        className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9B45E] px-3 font-semibold text-[#D9B45E] transition-colors duration-150 hover:bg-rail-2 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45"
      >
        <RotateCcw size={15} aria-hidden />{toast.undo}
      </button>
      <button onClick={() => desk.say(null)} aria-label={toast.dismiss} className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-rail-muted transition-colors duration-150 hover:bg-rail-2 hover:text-on-rail active:bg-rail-sel">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
