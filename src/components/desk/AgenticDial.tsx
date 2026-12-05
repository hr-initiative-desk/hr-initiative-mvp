"use client";

// The agentic dial, beside the Guide switch: Suggest, Fill in, Line up. Each stop says its name in words;
// the chosen one is an AI-blue fill inside a full hairline. Rules: src/lib/agentic/level.ts.
import type React from "react";
import { Sparkles } from "lucide-react";
import { LEVELS } from "@/lib/agentic/level";
import { agentic as a } from "@/ui/copy/agentic";
import { useAgentic } from "./useAgentic";

export function AgenticDial({ compact = false }: { compact?: boolean }) {
  const { level, setLevel } = useAgentic();
  // Radio pattern: arrows move and wrap, Home and End jump; focus follows the choice inside this dial only
  // (the phone header and the desktop bar each have one).
  const go = (k: number, box: HTMLElement) => {
    const next = LEVELS[(k + LEVELS.length) % LEVELS.length];
    setLevel(next);
    queueMicrotask(() => box.querySelector<HTMLButtonElement>(`[data-agentic="${next}"]`)?.focus());
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const k = LEVELS.indexOf(level);
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? k + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? k - 1 : e.key === "Home" ? 0 : e.key === "End" ? LEVELS.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    go(to, e.currentTarget);
  };
  return (
    <div className="flex items-center gap-2" data-guide="agentic" title={a.rule}>
      <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${compact ? "text-on-rail-muted" : "text-ink"}`}>
        <Sparkles size={16} aria-hidden className={compact ? "" : "text-ai-mark"} />{a.label}
      </span>
      <div role="radiogroup" aria-label={a.groupLabel} className={`inline-flex rounded-lg border p-0.5 ${compact ? "border-[#2E3239] bg-rail" : "border-line-strong bg-stone"}`}
        onKeyDown={onKey}>
        {LEVELS.map((l) => {
          const on = l === level;
          return (
            <button key={l} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-agentic={l} title={a.levels[l].hint} onClick={() => setLevel(l)}
              className={`min-h-8 cursor-pointer rounded-md border px-2.5 text-sm font-semibold transition-colors duration-150 ${on
                ? "border-ai-mark bg-ai text-ai-ink"
                : compact ? "border-transparent text-on-rail-muted hover:bg-rail-2 hover:text-on-rail active:bg-rail-sel" : "border-transparent text-muted hover:bg-raised hover:text-ink active:bg-stone-2"}`}>
              {a.levels[l].name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
